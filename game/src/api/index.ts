// The local stand-in for Laravel's /api/v1: same paths, same JSON, answered from the session.
import { type Texts, type Translate, translator } from './i18n.ts';
import { SaveError } from '../state.ts';
import { parseSession, type Session, type SessionStore, settle } from './session.ts';

export interface Deps {
  store: SessionStore;
  texts: Texts;
  /** Replaces the lookup in `texts`; the snapshot tests record keys and parameters instead of texts. */
  translate?: Translate;
  newSeed(): number;
  /** The date as the lobby shows it. */
  today(): string;
}

export interface Ctx {
  /** A copy. It becomes the session if the route answers below 400 and the save succeeds. */
  session: Session;
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  t: Translate;
  deps: Deps;
}

export interface Res {
  status?: number;
  body: unknown;
  /** Save the session although the answer is a refusal: looking into the cantina seats today's guests. */
  keep?: boolean;
}

/** Keyed by "METHOD /path/:param". */
export type Routes = Record<string, (ctx: Ctx) => Res>;

export interface LocalApi {
  handle(method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }>;
}

// ponytail: no percent-decoding, the screens only send ids and tab names.
const parseQuery = (search: string): Record<string, string> =>
  Object.fromEntries(
    search
      .split('&')
      .filter(Boolean)
      .map((pair) => pair.split('=') as [string, string]),
  );

function match(routes: Routes, method: string, pathname: string) {
  const parts = pathname.split('/');
  for (const [key, route] of Object.entries(routes)) {
    const [verb, pattern = ''] = key.split(' ');
    const wanted = pattern.split('/');
    if (verb !== method || wanted.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (
      wanted.every((w, i) => {
        const part = parts[i] ?? '';
        if (!w.startsWith(':')) return w === part;
        params[w.slice(1)] = part;
        return part !== '';
      })
    )
      return { route, params };
  }
  return null;
}

export function createLocalApi(deps: Deps, routes: Routes): LocalApi {
  const t = deps.translate ?? translator(deps.texts);
  /** The last parsed save; another tab may have written a newer one since. */
  let known: { json: string | null; session: Session } | null = null;
  const exclusive = <T>(work: () => Promise<T>): Promise<T> =>
    deps.store.exclusive ? deps.store.exclusive(work) : work();
  let queue: Promise<unknown> = Promise.resolve();
  let solRunning = false;

  async function run(method: string, path: string, body: unknown) {
    const [pathname = '', search = ''] = path.split('?');
    const found = match(routes, method, pathname);
    if (!found) return { status: 404, body: { message: 'Not Found' } };

    const json = await deps.store.load();
    let session: Session;
    if (known?.json === json) session = known.session;
    else {
      try {
        session = parseSession(json);
        known = { json, session };
      } catch (error) {
        if (!(error instanceof SaveError)) throw error;
        // Only the way out is open: keep a copy, load a file, or start over.
        if (method === 'GET' && pathname === '/save') return { status: 200, body: { save: json } };
        if (pathname !== '/save') return { status: 422, body: { error: 'save_unreadable' } };
        // A stand-in for the save routes to write into; never remembered, or the broken save would pass as empty.
        session = parseSession(null);
      }
    }
    const draft = structuredClone(session);
    const res = found.route({
      session: draft,
      params: found.params,
      query: parseQuery(search),
      body,
      t,
      deps,
    });
    const status = res.status ?? 200;
    if (status < 400 || res.keep) {
      settle(draft, deps.today());
      const next = JSON.stringify(draft);
      // An unreadable save is replaced even by a session that looks unchanged.
      if (next !== JSON.stringify(session) || (method !== 'GET' && pathname === '/save')) {
        await deps.store.save(next);
        known = { json: next, session: draft };
      }
    }
    return { status, body: res.body };
  }

  return {
    handle(method, path, body) {
      const isSol = method === 'POST' && path === '/sol/next';
      // As in Laravel: a double click must not push the run two Sols forward.
      if (isSol && solRunning) return Promise.resolve({ status: 409, body: { error: 'sol_advance_in_progress' } });
      if (isSol) solRunning = true;
      const result = queue.then(() => exclusive(() => run(method, path, body)));
      queue = result
        .catch(() => undefined)
        .finally(() => {
          if (isSol) solRunning = false;
        });
      return result;
    },
  };
}
