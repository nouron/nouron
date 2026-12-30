// The state of a new run at Sol 1.
import { config } from '../data.ts';
import { type GameState, SAVE_VERSION, type Tile } from '../state.ts';
import { COMMAND_CENTER, HARVESTER, HOUSING } from './ids.ts';
import { colonyZone, limitZoneHazards, mapTiles, ringCoords } from './map.ts';

function building(buildingId: number, tile: [number, number] | null): GameState['buildings'][number] {
  // Level 1 but visibly damaged (16/20), so that repairing matters early.
  return {
    buildingId,
    instanceId: 1,
    level: 1,
    statusPoints: 16,
    apSpent: 0,
    tileX: tile?.[0] ?? null,
    tileY: tile?.[1] ?? null,
    pendingUntilTick: null,
    placedAtTick: null,
    outageUntilTick: null,
    apCapTick: null,
    apCapSpent: 0,
  };
}

/** Ring 0 and 1 are the same every run: empty and explored. */
function core(): Tile[] {
  return [0, 1].flatMap((ring) =>
    ringCoords(ring).map(([q, r]) => ({
      q,
      r,
      ring,
      tileType: 'terrain_empty',
      eventType: null,
      isColonyZone: false,
      isScenery: false,
      isExplored: true,
      isDeepScanned: false,
      resourceAmount: null,
      resourceMax: null,
      findAmount: null,
    })),
  );
}

export function newRun(seed: bigint): GameState {
  if (seed < 0n) throw new RangeError('the seed must not be negative');
  const buildings = [building(COMMAND_CENTER, null), building(HARVESTER, [1, 0]), building(HOUSING, [0, 1])];
  const tiles = limitZoneHazards([...core(), ...mapTiles(seed)]);
  const zone = colonyZone(tiles, 1);
  const { commandCenter, housingComplex } = config.buildings;

  return {
    version: SAVE_VERSION,
    seed: seed.toString(),
    tick: 0,
    run: {
      status: 'active',
      phase: 1,
      nexusDebt: config.game.run.start_loan,
      phase2StartTick: null,
      failReason: null,
      objectives: [],
      score: null,
    },
    resources: {
      credits: config.game.run.start_loan,
      // Start colonists = housing of the start buildings.
      supply: Math.min(commandCenter.supply_cap + housingComplex.supply_cap, config.game.supply.cap_max),
      regolith: config.game.onboarding.start_regolith,
      compounds: 0,
      // More than zero so that there is no hunger on Sol 1.
      organics: 10,
      trust: config.game.trust.base,
    },
    buildings,
    apUsed: { tick: 0, amount: 0 },
    advisors: [],
    knowledge: [],
    dailyAp: {},
    trustParts: null,
    supplyCapFull: false,
    hunger: { streak: 0, unfed: 0, need: 0 },
    dismissed: [],
    trustEvents: [],
    plague: null,
    ships: [],
    nextShipId: 1,
    missions: [],
    training: [],
    salvageDue: 0,
    compoundsDue: 0,
    nexusImports: [],
    cantina: {
      offers: [],
      encounters: [],
      concerns: [],
      informations: [],
      used: { drillBuffer: false, veteranKnowledge: false, navDiscount: false, researcherKnowledge: false },
      drillBufferActive: false,
      navVoucherActive: false,
      story: { helped: [], left: { preacher: 0, founder: 0, stranger: 0 }, asked: null },
      relationships: [],
      codex: {},
      bartender: { adviceCount: 0, lastTick: null },
      vouchers: [],
      cast: null,
    },
    merchant: { visits: [] },
    secured: [],
    tiles: tiles.map((t) => ({ ...t, isColonyZone: zone.has(`${t.q},${t.r}`) })),
    sanction: null,
    events: [{ tick: 0, event: 'onboarding.nexus_briefing', area: 'nexus' }],
    actions: [],
  };
}
