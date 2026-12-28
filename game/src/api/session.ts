// What a player keeps: the current run and the profile that outlives it, stored as one record.
import { z } from 'zod';
import { config } from '../data.ts';
import { SaveError, stateSchema } from '../state.ts';

const int = z.number().int();

const runEntrySchema = z.object({
  id: int,
  state: stateSchema,
  name: z.string(),
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  /** Net change of the last Sol, for the command center. */
  lastSolDeltas: z.unknown(),
  /** Events up to this index count as read in the Nexus feed. */
  nexusReadUpTo: int,
});

const finishedRunSchema = z.object({
  id: int,
  status: z.enum(['completed', 'failed']),
  name: z.string(),
  tick: int,
  startedAt: z.string().nullable(),
  endedAt: z.string(),
  failReason: z.string().nullable(),
  score: int,
  objectives: z.array(z.object({ taskKey: z.string(), target: int, current: int, done: z.boolean() })),
});

const profileSchema = z.object({
  version: z.literal(1),
  name: z.string(),
  locale: z.string(),
  hintsEnabled: z.boolean(),
  dismissed: z.array(z.string()),
  codex: z.record(z.string(), int),
  nextRunId: int,
  finishedRuns: z.array(finishedRunSchema),
});

const sessionSchema = z.object({ run: runEntrySchema.nullable(), profile: profileSchema });

export type Session = z.infer<typeof sessionSchema>;
export type RunEntry = z.infer<typeof runEntrySchema>;
export type Profile = z.infer<typeof profileSchema>;

export const emptyProfile = (): Profile => ({
  version: 1,
  name: 'Commander',
  locale: 'de',
  hintsEnabled: true,
  dismissed: [],
  codex: {},
  nextRunId: 1,
  finishedRuns: [],
});

/** Where the session is kept, as JSON text. One record, so run and profile are always written together. */
export interface SessionStore {
  load(): Promise<string | null>;
  save(json: string): Promise<void>;
  /** Runs `work` while no other tab reads or writes the record. */
  exclusive?<T>(work: () => Promise<T>): Promise<T>;
}

export function memorySessionStore(initial: string | null = null): SessionStore {
  let data = initial;
  return {
    load: () => Promise.resolve(data),
    save: (json) => {
      data = json;
      return Promise.resolve();
    },
  };
}

export function parseSession(json: string | null): Session {
  if (json === null) return { run: null, profile: emptyProfile() };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new SaveError('invalid save: not JSON');
  }
  const result = sessionSchema.safeParse(raw);
  if (!result.success) throw new SaveError(`invalid save: ${result.error.message}`);
  return result.data;
}

type Result = Profile['finishedRuns'][number];

/** The name comes from the seed. Runs from before the generated names never match. */
const sameRun = (a: Pick<Result, 'name' | 'startedAt'>, b: Pick<Result, 'name' | 'startedAt'>) =>
  a.name !== '' && a.name === b.name && a.startedAt === b.startedAt;

/** A run played on from an older file: its result, and with it its codex, is already in the profile. */
export const alreadyCounted = ({ run, profile }: Session): boolean =>
  run !== null && profile.finishedRuns.some((f) => sameRun(f, run));

/**
 * Loads a file into the session. The file's running run replaces the one here; results and codex are joined, so
 * nothing the player unlocked on this device is lost. A device nobody has played on takes the file as it is.
 */
export function mergeSave(session: Session, file: Session): void {
  const { profile } = session;
  if (session.run === null && profile.finishedRuns.length === 0) {
    Object.assign(session, file);
    return;
  }
  for (const [slug, n] of Object.entries(file.profile.codex)) {
    profile.codex[slug] = Math.max(profile.codex[slug] ?? 0, n);
  }
  const content = (r: Result) => JSON.stringify({ ...r, id: 0 });
  const added = file.profile.finishedRuns.filter(
    (r) => !profile.finishedRuns.some((own) => sameRun(own, r) || content(own) === content(r)),
  );
  const day = (r: Result) => r.endedAt.split('.').reverse().join(''); // stored as 31.12.2026
  profile.finishedRuns = [...profile.finishedRuns, ...added.map((r) => ({ ...r, id: profile.nextRunId++ }))].sort(
    (a, b) => day(a).localeCompare(day(b)),
  );
  if (file.run?.endedAt === null) {
    session.run = { ...file.run, id: profile.nextRunId++ };
    profile.dismissed = file.profile.dismissed; // hints belong to the run
  }
}

/** What a call changed about the player rather than the run: a run that ended. */
export function settle(session: Session, today: string): void {
  const { run, profile } = session;
  if (!run) return;

  const { status } = run.state.run;
  if (status === 'active' || run.endedAt !== null) return;
  run.endedAt = today;
  if (alreadyCounted(session)) profile.finishedRuns = profile.finishedRuns.filter((f) => !sameRun(f, run));
  else {
    const max = config.game.character_codex.entries_per_character;
    for (const [slug, n] of Object.entries(run.state.cantina.codex)) {
      profile.codex[slug] = Math.min(max, (profile.codex[slug] ?? 0) + n);
    }
  }
  profile.finishedRuns.push({
    id: run.id,
    status,
    name: run.name,
    tick: run.state.tick,
    startedAt: run.startedAt,
    endedAt: today,
    failReason: run.state.run.failReason,
    score: run.state.run.score ?? 0,
    objectives: run.state.run.objectives.map((o) => ({
      taskKey: o.taskKey,
      target: o.target,
      current: o.current,
      done: o.completedAt !== null,
    })),
  });
}
