import { it } from 'vitest';
import { levelOf } from '../src/rules/economy.ts';
import { BAR } from '../src/rules/ids.ts';
import { codexEntries } from '../src/rules/codex.ts';
import { seat } from '../src/rules/presence.ts';
import type { GameState } from '../src/state.ts';
import { applyOverrides, applyRowGrants, replaySols } from './replayHelpers.ts';

/**
 * Only the cast of the running Sol matters. PHP stores it on the first look, also when the action is
 * refused; here a refused action leaves no trace. The draw is the same, so seat a copy when the
 * recording has looked.
 */
let looked = false;
function castOf(state: GameState): unknown {
  let cast = state.cantina.cast;
  if (cast?.tick !== state.tick && looked) {
    const copy = structuredClone(state);
    seat(copy);
    cast = copy.cantina.cast;
  }
  // Without a cantina the cast has no effect.
  return cast?.tick === state.tick && levelOf(state, BAR) >= 1 ? [cast.tick, cast.size, cast.figures] : null;
}

/** The same shape as ExportCantinaGoldenTest::cantinaState(). */
const cantinaState = (state: GameState, before: GameState) => ({
  events: state.events.slice(before.events.length).map((e) => e.event),
  offers: state.cantina.offers.map((o) => [
    o.rollKey,
    o.fromMerchant,
    o.giveResourceId,
    o.giveAmount,
    o.getResourceId,
    o.getAmount,
    o.expiresTick,
    o.accepted,
    o.negotiated,
  ]),
  encounters: state.cantina.encounters.map((e) => [
    e.type,
    e.giveResourceId,
    e.giveAmount,
    e.creditsAmount,
    e.durationTicks,
    e.expiresTick,
    e.accepted,
    e.resolved,
    e.endsTick,
  ]),
  concerns: state.cantina.concerns.map((c) => [c.slug, c.createdTick, c.expiresTick, c.resolved]),
  informations: state.cantina.informations.map((c) => [c.slug, c.outcome, c.createdTick, c.expiresTick, c.resolved]),
  visits: state.merchant.visits.map((v) => [v.tickStart, v.tickEnd, v.items.map((i) => [i.type, i.cost, i.sold])]),
  codex: Object.entries(codexEntries(state)).sort(([a], [b]) => (a < b ? -1 : 1)),
  relationships: [...state.cantina.relationships]
    .sort((a, b) => (a.character < b.character ? -1 : 1))
    .map((r) => [r.character, r.level, r.apSpent]),
  bartender:
    state.cantina.bartender.lastTick === null
      ? null
      : [state.cantina.bartender.adviceCount, state.cantina.bartender.lastTick],
  used: [
    state.cantina.used.drillBuffer,
    state.cantina.used.veteranKnowledge,
    state.cantina.used.navDiscount,
    state.cantina.used.researcherKnowledge,
    state.cantina.drillBufferActive,
    state.cantina.navVoucherActive,
  ],
  vouchers: state.cantina.vouchers.map((v) => [v.amount, v.expiresTick, v.consumed]),
  cast: castOf(state),
  ships: state.ships.map((s) => [s.shipId, s.bay, s.state, s.deliverAtTick, s.pendingUntilTick]),
});

export function cantinaParity(golden: {
  overrides: Record<string, unknown>;
  runs: { seed: string; steps: Parameters<typeof replaySols>[1] }[];
}): void {
  applyOverrides(golden.overrides);
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, applyRowGrants, cantinaState, (expected) => {
        // Drop rows of earlier Sols from the recording.
        const recorded = expected as { tick: number; cast: [number] | null; buildings: number[][] };
        const cantina = recorded.buildings.some(([id, , level = 0]) => id === BAR && level >= 1);
        if (recorded.cast?.[0] !== recorded.tick || !cantina) recorded.cast = null;
        looked = recorded.cast !== null;
      });
    },
    60_000,
  );
}
