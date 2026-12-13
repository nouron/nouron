import { z } from 'zod';

export const SAVE_VERSION = 1;

const int = z.number().int();

const tileSchema = z.object({
  q: int,
  r: int,
  ring: int,
  tileType: z.string(),
  eventType: z.string().nullable(),
  isColonyZone: z.boolean(),
  isExplored: z.boolean(),
  isDeepScanned: z.boolean(),
  resourceAmount: int.nullable(),
  resourceMax: int.nullable(),
});

const stateSchema = z.object({
  version: z.literal(SAVE_VERSION),
  /** Decimal string: run seeds go up to 2^63 and do not fit a JSON number. */
  seed: z.string().regex(/^\d+$/),
  tick: int,
  run: z.object({ status: z.enum(['active', 'completed', 'failed']), phase: int, nexusDebt: int }),
  resources: z.object({
    credits: int,
    supply: int,
    regolith: int,
    compounds: int,
    organics: int,
    trust: int,
  }),
  buildings: z.array(
    z.object({
      buildingId: int,
      instanceId: int,
      level: int,
      statusPoints: z.number(),
      apSpent: int,
      tileX: int.nullable(),
      tileY: int.nullable(),
      pendingUntilTick: int.nullable(),
      placedAtTick: int.nullable(),
      /** AP invested under the per-Sol cap; only counts while apCapTick is the current tick. */
      apCapTick: int.nullable(),
      apCapSpent: int,
    }),
  ),
  /** AP taken from the pool; only counts while the tick is the current one. */
  apUsed: z.object({ tick: int, amount: int }),
  advisors: z.array(z.object({ personellId: int, rank: int })),
  /** An advisor dismissed on this tick cannot be hired again before the next one. */
  dismissed: z.array(z.object({ personellId: int, tick: int })),
  /** Queued for the Sol tick that turns them into trust. */
  trustEvents: z.array(z.object({ tick: int, type: z.string() })),
  tiles: z.array(tileSchema),
  events: z.array(z.object({ tick: int, event: z.string(), area: z.string() })),
  /** Every successful player action, in order: the basis for replaying a run later. */
  actions: z.array(z.object({ tick: int, action: z.looseObject({ type: z.string() }) })),
});

export type GameState = z.infer<typeof stateSchema>;
export type Tile = z.infer<typeof tileSchema>;

export class SaveError extends Error {}

/** Validates anything that comes from storage or an imported file. */
export function parseSave(raw: unknown): GameState {
  const version = (raw as { version?: unknown } | null)?.version;
  if (typeof version === 'number' && version > SAVE_VERSION) {
    throw new SaveError(`save version ${version} is newer than this game (${SAVE_VERSION})`);
  }
  const parsed = stateSchema.safeParse(raw);
  if (!parsed.success) throw new SaveError(`invalid save: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}
