import { expect, it, describe } from 'vitest';
import type { GameState } from '../src/state.ts';
import golden from './golden/cantina.json' with { type: 'json' };
import { applyOverrides, applyRowGrants, replaySols } from './replayHelpers.ts';

applyOverrides(golden.overrides);

/** The same shape as ExportCantinaGoldenTest::cantinaState(). */
const cantinaState = (state: GameState, before: GameState) => ({
  events: state.events
    .slice(before.events.length)
    .map((e) => e.event)
    .filter((e) => !e.startsWith('hangar.')),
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
  met: [...state.cantina.met].sort(),
});

describe('cantina and merchant parity with PHP', () => {
  it('recorded something to compare', () => {
    expect(golden.runs.length).toBeGreaterThan(0);
  });
  it.each(golden.runs)(
    'seed $seed replays identically',
    ({ seed, steps }) => {
      replaySols(seed, steps, applyRowGrants, cantinaState);
    },
    60_000,
  );
});
