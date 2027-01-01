import { z } from 'zod';
import { buildings, config, researches } from './data.ts';
import type { GameEvent } from './events.ts';

export const SAVE_VERSION = 1;

const int = z.number().int();
const count = int.nonnegative();

const researchIds = new Set(researches.map((r) => r.id));
const buildingIds = new Set(buildings.map((b) => b.id));
const advisorIds = new Set(Object.values(config.advisors).map((a) => a.id));

const unique = <T>(list: T[], key: (item: T) => string): boolean => new Set(list.map(key)).size === list.length;

const tileSchema = z
  .object({
    q: int,
    r: int,
    ring: int,
    tileType: z.string(),
    eventType: z.string().nullable(),
    isColonyZone: z.boolean(),
    /** Wider-map ground: explorable, with finds, but never buildable and never in the colony zone. */
    isScenery: z.boolean().default(false),
    isExplored: z.boolean(),
    isDeepScanned: z.boolean(),
    resourceAmount: int.nullable(),
    resourceMax: int.nullable(),
    /** What is left of a find; null = nothing taken yet. */
    findAmount: count.nullable().default(null),
  })
  // Saves from before 2026-12-29: the command center did not explore the tiles it added to the zone.
  .transform((t) => ({ ...t, isExplored: t.isExplored || t.isColonyZone }));

const cantinaSchema = z.object({
  /** In the order they appeared; `rollKey` names them. */
  offers: z.array(
    z.object({
      rollKey: int,
      fromMerchant: z.boolean(),
      giveResourceId: int,
      giveAmount: count,
      getResourceId: int,
      getAmount: count,
      expiresTick: int,
      accepted: z.boolean(),
      negotiated: z.boolean(),
    }),
  ),
  /** At most one of each appears per Sol, so the Sol names it. */
  encounters: z.array(
    z.object({
      createdTick: int,
      type: z.enum(['wager', 'auction', 'contract']),
      giveResourceId: int.nullable(),
      giveAmount: count.nullable(),
      winChance: z.number().nullable(),
      creditsAmount: count,
      durationTicks: count.nullable(),
      expiresTick: int,
      accepted: z.boolean(),
      resolved: z.boolean(),
      endsTick: int.nullable(),
    }),
  ),
  concerns: z.array(z.object({ slug: z.string(), createdTick: int, expiresTick: int, resolved: z.boolean() })),
  informations: z.array(
    z.object({
      slug: z.enum(['veteran', 'ai_researcher']),
      outcome: z.string(),
      createdTick: int,
      expiresTick: int,
      resolved: z.boolean(),
    }),
  ),
  /** Once-per-run outcomes of Deva and Lenn, and what of them is still waiting to take effect. */
  used: z.object({
    drillBuffer: z.boolean(),
    veteranKnowledge: z.boolean(),
    navDiscount: z.boolean(),
    researcherKnowledge: z.boolean(),
  }),
  drillBufferActive: z.boolean(),
  navVoucherActive: z.boolean(),
  /** Sorel, Aldra and the stranger: who has helped already, how much of it is left, and the answer of the last talk. */
  story: z
    .object({
      helped: z.array(z.string()),
      left: z.object({ preacher: count, founder: count, stranger: count }),
      asked: z.object({ tick: int, helped: z.boolean() }).nullable(),
    })
    .default(() => ({ helped: [], left: { preacher: 0, founder: 0, stranger: 0 }, asked: null })),
  /** Characters met in this run and how close the colony is to them. */
  relationships: z.array(
    z.object({
      character: z.string(),
      level: count,
      apSpent: count,
      /** Sol in which somebody became known just by sitting there: on that Sol they are still a new guest. */
      firstSeen: int.optional(),
    }),
  ),
  /** How often each character's codex was advanced in this run. */
  codex: z.record(z.string(), count),
  /** Tomas' advice. */
  bartender: z.object({ adviceCount: count, lastTick: int.nullable() }),
  /** Discounts on one building level, won in the cantina. */
  vouchers: z.array(z.object({ amount: count, expiresTick: int.nullable(), consumed: z.boolean() })),
  /** Who sits in the cantina on `tick`; filled on the first look of a Sol. */
  cast: z.object({ tick: int, size: count, figures: z.array(z.string()) }).nullable(),
});

const merchantSchema = z.object({
  /** In order; a Sol starts at most one. */
  visits: z.array(
    z.object({
      tickStart: int,
      tickEnd: int,
      visited: z.boolean(),
      items: z.array(z.object({ type: z.string(), cost: count, sold: z.boolean() })),
    }),
  ),
});

/** Only the frame is checked: a name or detail from an older save must not make it unreadable. */
const eventSchema = z.object({
  tick: int,
  event: z.string(),
  area: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
}) as unknown as z.ZodType<GameEvent>;

export const stateSchema = z.object({
  version: z.literal(SAVE_VERSION),
  /** Decimal string: run seeds go up to 2^63 and do not fit a JSON number. */
  seed: z.string().regex(/^\d+$/),
  tick: int,
  run: z.object({
    status: z.enum(['active', 'completed', 'failed']),
    phase: int,
    nexusDebt: int,
    phase2StartTick: int.nullable(),
    failReason: z.string().nullable(),
    objectives: z.array(
      z.object({
        taskKey: z.string(),
        target: count,
        current: count,
        /** Consecutive Sols a streak task has held. */
        streak: count,
        best: count,
        completedAt: int.nullable(),
      }),
    ),
    /** Set when the run ends; a lost run scores nothing. */
    score: count.nullable(),
  }),
  resources: z.object({
    credits: count,
    supply: count,
    regolith: count,
    compounds: count,
    organics: count,
    trust: count,
  }),
  buildings: z
    .array(
      z.object({
        buildingId: int.refine((id) => buildingIds.has(id), 'unknown building'),
        instanceId: int,
        level: int,
        statusPoints: z.number(),
        apSpent: int,
        tileX: int.nullable(),
        tileY: int.nullable(),
        pendingUntilTick: int.nullable(),
        placedAtTick: int.nullable(),
        /** Geological instability: no production up to and including this Sol. */
        outageUntilTick: int.nullable(),
        /** AP invested under the per-Sol cap; only counts while apCapTick is the current tick. */
        apCapTick: int.nullable(),
        apCapSpent: count,
      }),
    )
    .refine((list) => unique(list, (b) => `${b.buildingId}/${b.instanceId}`), 'duplicate building'),
  /** AP taken from the pool; only counts while the tick is the current one. */
  /** Negative when a merchant's AP package gave more than was spent. */
  apUsed: z.object({ tick: int, amount: int }),
  advisors: z
    .array(
      z.object({
        personellId: int.refine((id) => advisorIds.has(id), 'unknown advisor'),
        rank: int.min(1).max(3),
        activeTicks: count,
        /** Set by a Nexus sanction: the advisor is away until this Sol (rules/ap.ts isLocked). */
        lockedUntilTick: int.nullable(),
      }),
    )
    .refine((list) => unique(list, (a) => String(a.personellId)), 'duplicate advisor'),
  /** A missed Nexus checkpoint: the answer is due, or the named advisor leaves, when the Sol ends. */
  sanction: z
    .object({ tick: int, personellId: int.nullable().default(null) })
    .nullable()
    .default(null),
  /** Sols in a row without enough Organics, and the shortfall of the last one. */
  /** The sources behind `resources.trust` as of the last Sol change. */
  trustParts: z
    .object({
      base: int,
      buildings: int,
      research: int,
      events: int,
      hunger: int,
      homesick: int.default(0),
      channel: int.default(0),
      nexus: int.default(0),
      total: int,
    })
    .nullable(),
  /** The workplaces have reached the supply cap at some Sol change. */
  supplyCapFull: z.boolean(),
  hunger: z.object({ streak: int, unfed: int, need: int }),
  /** An advisor dismissed on this tick cannot be hired again before the next one. */
  dismissed: z.array(z.object({ personellId: int, tick: int })),
  knowledge: z
    .array(
      z.object({
        researchId: int.refine((id) => researchIds.has(id), 'unknown knowledge'),
        level: count,
        apSpent: count,
        statusPoints: count,
      }),
    )
    .refine((list) => unique(list, (k) => String(k.researchId)), 'duplicate knowledge'),
  /** Per-Sol caps (knowledge, free exploration) by key; only counts while the tick is the current one. */
  dailyAp: z.record(z.string(), z.object({ tick: int, spent: count })),
  plague: z.object({ untilTick: int, apReduction: count }).nullable(),
  /** Buildings secured against the storm announced on `warningTick`. */
  secured: z.array(z.object({ tick: int, warningTick: int, buildingId: int, instanceId: int })),
  /** Queued for the Sol tick that turns them into trust. */
  trustEvents: z.array(z.object({ tick: int, type: z.string() })),
  /** Ships in the order they were created; ids are never reused. */
  ships: z
    .array(
      z.object({
        id: int,
        shipId: int,
        /** Null while the ship waits for a free hangar bay; bay 0 is the apron. */
        bay: int.min(0).max(3).nullable(),
        state: z.enum(['building', 'docked', 'dispatched', 'pending']),
        statusPoints: z.number(),
        apSpent: count,
        deliverAtTick: int.nullable(),
        pendingUntilTick: int.nullable(),
      }),
    )
    .refine((list) => unique(list, (s) => String(s.id)), 'duplicate ship'),
  nextShipId: int,
  /** Every mission of the run, finished ones too: seeds and tasks count them. */
  missions: z.array(
    z.object({
      key: z.string(),
      bay: int,
      solDistance: count,
      difficulty: z.enum(['easy', 'normal', 'hard']),
      dispatchTick: int,
      recallTick: int.nullable(),
      state: z.enum(['active', 'completed', 'recalled', 'aborted']),
      succeeded: z.boolean().nullable(),
      /** The knowledge a data sweep flies for. */
      researchId: int.optional(),
      /** The find a salvage flight flies to. */
      target: z.object({ q: int, r: int }).optional(),
      /** The stranger promised that it succeeds. */
      sure: z.boolean().optional(),
    }),
  ),
  /** Path depth of the mission families. */
  training: z.array(z.object({ family: z.string(), level: count, apSpent: count })),
  /** Regolith salvaged by hand, delivered with the next Sol. */
  salvageDue: count.default(0),
  /** The same for compounds from the supply drop. */
  compoundsDue: count.default(0),
  /** Paid Nexus imports that are still under way. */
  nexusImports: z.array(z.object({ resourceId: int, amount: count, deliverAtTick: int })),
  cantina: cantinaSchema,
  merchant: merchantSchema,
  tiles: z.array(tileSchema),
  events: z.array(eventSchema),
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
