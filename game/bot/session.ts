// The bot's seat at the game: it acts only through the local API, like a player.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createLocalApi, type Deps } from '../src/api/index.ts';
import { routes } from '../src/api/routes.ts';
import { memorySessionStore, parseSession, type Session, type SessionStore } from '../src/api/session.ts';
import { apAvailable } from '../src/rules/ap.ts';
import { recordRegolith } from '../src/rules/ledger.ts';
import type { GameState } from '../src/state.ts';
import type { Profile } from './profile.ts';

export interface LogEntry {
  sol: number;
  rule: string;
  url: string;
  status: number;
  ok: boolean;
  error: string | null;
  ap_before: number;
  ap_after: number;
  regolith_before: number;
  regolith_after: number;
  organics_before: number;
  organics_after: number;
  payload_hash: string;
}

export interface Answer {
  status: number;
  ok: boolean;
  error: string | null;
  body: Record<string, unknown>;
}

const lang = (locale: string): unknown =>
  JSON.parse(readFileSync(new URL(`../src/data/lang/${locale}.json`, import.meta.url), 'utf8'));

export class BotSession {
  sol = 0;
  log: LogEntry[] = [];
  /** Regolith bookings per Sol by tag; amounts are positive. */
  regolithLedger: Partial<Record<number, { in: Record<string, number>; out: Record<string, number> }>> = {};
  regolithStartStock = 0;
  blockedThisSol: string[] = [];
  lambdaAp: number | null = null;
  regolithHold = 0;
  holdExemptBuildingId: number | null = null;
  savingsGoalStep: string | null = null;

  private memo = new Map<string, { at: number; value: unknown }>();
  private parsed: Session | null = null;
  private readonly store: SessionStore;
  private readonly deps: Deps;

  readonly profile: Profile;

  private constructor(seed: number, profile: Profile) {
    this.profile = profile;
    const inner = memorySessionStore();
    this.store = {
      load: () => inner.load(),
      save: (json) => {
        this.parsed = parseSession(json);
        return inner.save(json);
      },
    };
    this.deps = {
      store: this.store,
      texts: { de: lang('de') },
      translate: (key) => key,
      newSeed: () => seed,
      today: () => '2000-01-01',
    };
  }

  static async boot(seed: number, profile: Profile): Promise<BotSession> {
    const bot = new BotSession(seed, profile);
    for (const path of ['/run/new', '/lobby/start']) {
      const res = await bot.call('POST', path);
      if (res.status >= 400) throw new Error(`${path} answered ${res.status}: ${JSON.stringify(res.body)}`);
    }
    bot.regolithStartStock = bot.state.resources.regolith;
    return bot;
  }

  // A new API per call: it caches the session, and the bot writes into the store itself (seating).
  private async call(method: string, path: string, body?: unknown) {
    const bookings: [string, number][] = [];
    recordRegolith((tag, delta) => bookings.push([tag, delta]));
    try {
      const res = await createLocalApi(this.deps, routes).handle(method, path, body);
      // A rejected request saves nothing.
      if (res.status < 400) for (const [tag, delta] of bookings) this.book(tag, delta);
      return res;
    } finally {
      recordRegolith(null);
    }
  }

  private book(tag: string, delta: number): void {
    const row = (this.regolithLedger[this.sol] ??= { in: {}, out: {} });
    const side = delta > 0 ? row.in : row.out;
    side[tag] = (side[tag] ?? 0) + Math.abs(delta);
  }

  get state(): GameState {
    const run = this.parsed?.run;
    if (!run) throw new Error('no run');
    return run.state;
  }

  /** Run and profile as stored: what the settings screen saves and loads. */
  get saved(): string {
    return JSON.stringify(this.parsed);
  }

  /** Keeps a change a rule made while looking, such as seating today's cantina guests. */
  async persist(): Promise<void> {
    await this.store.save(JSON.stringify(this.parsed));
  }

  get active(): boolean {
    return this.state.run.status === 'active';
  }

  async act(rule: string, method: string, url: string, payload?: Record<string, unknown>): Promise<Answer> {
    const before = this.figures();
    const res = await this.peek(url, method, payload ?? {});
    const after = this.figures();
    this.log.push({
      sol: this.sol,
      rule,
      url,
      status: res.status,
      ok: res.ok,
      error: res.error,
      ap_before: before.ap,
      ap_after: after.ap,
      regolith_before: before.regolith,
      regolith_after: after.regolith,
      organics_before: before.organics,
      organics_after: after.organics,
      // As PHP hashes it: an empty payload is an empty array there.
      payload_hash: createHash('md5')
        .update(payload ? JSON.stringify(payload) : '[]')
        .digest('hex'),
    });
    return res;
  }

  async peek(url: string, method = 'GET', body?: unknown): Promise<Answer> {
    const res = await this.call(method, url, body);
    if (res.status >= 500 || res.status === 409) {
      throw new Error(`${method} ${url} answered ${res.status}: ${JSON.stringify(res.body)}`);
    }
    const answer = (res.body ?? {}) as { ok?: boolean; error?: string };
    return {
      status: res.status,
      ok: answer.ok ?? res.status < 400,
      error: answer.error ?? null,
      body: answer,
    };
  }

  nextSol(): Promise<Answer> {
    this.sol++;
    return this.act('sol_next', 'POST', '/sol/next');
  }

  private figures() {
    const { state } = this;
    return { ap: apAvailable(state), regolith: state.resources.regolith, organics: state.resources.organics };
  }

  /** Cached until the next action: nothing a rule reads can change before it. */
  async remember<T>(key: string, compute: () => Promise<T>): Promise<T> {
    const hit = this.memo.get(key);
    if (hit?.at === this.log.length) return hit.value as T;
    const at = this.log.length;
    const value = await compute();
    this.memo.set(key, { at, value });
    return value;
  }
}
