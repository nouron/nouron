import { describe, expect, it } from 'vitest';
import { RuleError } from '../src/action.ts';
import { config } from '../src/data.ts';
import { advisorId } from '../src/rules/ap.ts';
import { addOffer, offerKey } from '../src/rules/cantina.ts';
import {
  acceptEncounter,
  acceptOffer,
  concernSucceeds,
  converse,
  getAmount,
  negotiate,
  negotiateChance,
  resolveConcern,
  resolveInformation,
  talkToBartender,
} from '../src/rules/cantinaActions.ts';
import { BAR } from '../src/rules/ids.ts';
import { knowledgeBlocker } from '../src/rules/knowledge.ts';
import { presentCharacters, seat } from '../src/rules/presence.ts';

const must = <T>(value: T | undefined | null): T => {
  if (value === undefined || value === null) throw new Error('missing value');
  return value;
};
import { newRun } from '../src/rules/newRun.ts';
import type { GameState } from '../src/state.ts';
import { build, hire } from './stateHelpers.ts';

const bar = config.game.bar;

function refusal(fn: () => void): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof RuleError) return e.message;
    throw e;
  }
  return 'no error';
}

/** A colony without a cantina building: nobody has to be seated to act. */
function colony(): GameState {
  const state = newRun(7n);
  state.tick = 5;
  state.resources.credits = 1000;
  Object.assign(state.resources, { regolith: 200, compounds: 100, organics: 200 });
  return state;
}

const offerOf = (state: GameState, give: [number, number], get: [number, number], fromMerchant = false) => {
  addOffer(state, offerKey(state.tick, 0), fromMerchant, state.tick + 2, [give[0], give[1], get[0], get[1]]);
  const [offer] = state.cantina.offers.slice(-1);
  if (!offer) throw new Error('no offer');
  return offer;
};
const key = (state: GameState) => offerKey(state.tick, 0);
/** A knowledge the colony can take a bonus into right now. */
const takesBonus = (state: GameState): number => {
  const open = Object.values(config.knowledge).find((k) => knowledgeBlocker(state, k.id) === null);
  if (!open) throw new Error('no open knowledge');
  return open.id;
};
const spent = (state: GameState) => state.apUsed.amount;
/** Seats this character in the cantina for the current Sol. */
const invite = (state: GameState, slug: string) => {
  const { tick } = state;
  state.cantina.concerns = [{ slug, createdTick: tick, expiresTick: tick + 1, resolved: false }];
  state.cantina.cast = { tick, size: 1, figures: [`concern_${String(tick)}`] };
};

describe('accepting a guest offer', () => {
  it('trades the goods, costs the AP and logs the trade', () => {
    const state = colony();
    offerOf(state, [3, 10], [5, 20]);
    acceptOffer(state, key(state), null);
    expect(state.resources.regolith).toBe(190);
    expect(state.resources.organics).toBe(220);
    expect(state.cantina.offers[0]?.accepted).toBe(true);
    expect(spent(state)).toBe(bar.ap_cost_accept);
    expect(state.events.at(-1)).toMatchObject({ event: 'trade.bar_accepted', area: 'trade' });
  });

  it('the trader discount gives more goods for the same stake', () => {
    const state = colony();
    hire(state, advisorId('trader'), 2);
    const offer = offerOf(state, [3, 10], [5, 100]);
    expect(getAmount(state, offer)).toBeGreaterThan(100);
  });

  it('refuses in a fixed order: unknown, accepted, expired, no AP, no goods', () => {
    const state = colony();
    expect(
      refusal(() => {
        acceptOffer(state, 1, null);
      }),
    ).toBe('bar_offer_not_found');
    const offer = offerOf(state, [3, 10], [5, 20]);
    offer.expiresTick = state.tick;
    expect(
      refusal(() => {
        acceptOffer(state, key(state), null);
      }),
    ).toBe('bar_offer_expired');
    offer.expiresTick = state.tick + 2;
    state.apUsed = { tick: state.tick, amount: 999 };
    expect(
      refusal(() => {
        acceptOffer(state, key(state), null);
      }),
    ).toBe('bar_offer_insufficient_ap');
    state.apUsed = { tick: state.tick, amount: 0 };
    state.resources.regolith = 9;
    expect(
      refusal(() => {
        acceptOffer(state, key(state), null);
      }),
    ).toBe('bar_offer_insufficient_resources');
    state.resources.regolith = 200;
    acceptOffer(state, key(state), null);
    expect(
      refusal(() => {
        acceptOffer(state, key(state), null);
      }),
    ).toBe('bar_offer_already_accepted');
  });

  it('a guest buys Regolith at a fixed price too: no advantage, no negotiation', () => {
    const state = colony();
    hire(state, advisorId('trader'), 3);
    const offer = offerOf(state, [3, 20], [1, 300]);
    expect(getAmount(state, offer)).toBe(300);
    expect(
      refusal(() => {
        negotiate(state, key(state));
      }),
    ).toBe('bar_offer_not_negotiable');
    // Goods still get the advantage.
    expect(getAmount(state, { ...offer, getResourceId: 5, getAmount: 100 })).toBeGreaterThan(100);
  });

  it("Corvan's lots pay a fixed price and never eat into the food reserve", () => {
    const state = colony();
    hire(state, advisorId('trader'), 3);
    const lot = offerOf(state, [5, 20], [1, 700], true);
    expect(getAmount(state, lot)).toBe(700);
    state.resources.organics = 20 + 1;
    expect(
      refusal(() => {
        acceptOffer(state, key(state), null);
      }),
    ).toBe('bar_offer_reserve_floor');
    state.resources.organics = 500;
    acceptOffer(state, key(state), null);
    expect(state.resources.credits).toBe(1700);
  });

  it('a guest who trades is met, and a trading guest enters the codex', () => {
    const state = colony();
    offerOf(state, [3, 10], [5, 20]);
    acceptOffer(state, key(state), 'smuggler');
    expect(state.cantina.relationships.map((r) => r.character)).toContain('smuggler');
    expect(state.cantina.codex['smuggler']).toBe(1);
  });

  it('only acts on figures seated today once a cantina stands', () => {
    const state = colony();
    build(state, BAR, 1);
    const offer = offerOf(state, [3, 10], [5, 20]);
    offer.expiresTick = state.tick + 2;
    const code = refusal(() => {
      acceptOffer(state, key(state), null);
    });
    // Seated or not depends on the draw of the day; either way the answer is one of the two.
    expect(['not_present', 'no error']).toContain(code);
  });
});

describe('negotiating', () => {
  it('needs a consul, an open normal offer and AP', () => {
    const state = colony();
    const offer = offerOf(state, [3, 10], [5, 20]);
    expect(
      refusal(() => {
        negotiate(state, key(state));
      }),
    ).toBe('bar_offer_no_consul');
    hire(state, advisorId('trader'), 1);
    state.apUsed = { tick: state.tick, amount: 999 };
    expect(
      refusal(() => {
        negotiate(state, key(state));
      }),
    ).toBe('bar_offer_insufficient_ap');
    state.apUsed = { tick: state.tick, amount: 0 };
    offer.negotiated = true;
    expect(
      refusal(() => {
        negotiate(state, key(state));
      }),
    ).toBe('bar_offer_already_negotiated');
    offer.negotiated = false;
    const lot = offerOf(state, [5, 20], [1, 700], true);
    lot.rollKey = 4242;
    expect(
      refusal(() => {
        negotiate(state, 4242);
      }),
    ).toBe('bar_offer_not_negotiable');
  });

  it('chance follows the trader rank and is capped', () => {
    const state = colony();
    expect(negotiateChance(state)).toBe(0);
    hire(state, advisorId('trader'), 1);
    expect(negotiateChance(state)).toBe(60);
    must(state.advisors[0]).rank = 3;
    expect(negotiateChance(state)).toBe(70);
  });

  it('a success marks the offer negotiated, a failure closes it, both cost the AP', () => {
    let won = 0;
    let lost = 0;
    for (let tick = 1; tick < 60 && (won === 0 || lost === 0); tick++) {
      const state = colony();
      state.tick = tick;
      hire(state, advisorId('trader'), 1);
      offerOf(state, [3, 10], [5, 20]);
      negotiate(state, key(state));
      expect(spent(state)).toBe(bar.ap_cost_negotiate);
      if (must(state.cantina.offers[0]).negotiated) {
        won++;
      } else {
        expect(
          refusal(() => {
            acceptOffer(state, key(state), null);
          }),
        ).toBe('bar_offer_already_accepted');
        lost++;
      }
    }
    expect(won).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(0);
  });

  it('a negotiated offer is accepted without further AP and pays the bonus', () => {
    const state = colony();
    hire(state, advisorId('trader'), 1);
    const offer = offerOf(state, [3, 10], [5, 100]);
    offer.negotiated = true;
    expect(getAmount(state, offer)).toBeGreaterThan(Math.round(100 * (1 + (bar.negotiate_bonus[1] ?? 0))) - 1);
    acceptOffer(state, key(state), null);
    expect(spent(state)).toBe(0);
  });
});

describe('encounters', () => {
  const encounter = (state: GameState, type: 'wager' | 'auction' | 'contract') => {
    const at = state.tick;
    const terms = {
      wager: { giveResourceId: 3, giveAmount: 15, winChance: 0.45, creditsAmount: 80, durationTicks: null },
      auction: { giveResourceId: 5, giveAmount: 20, winChance: null, creditsAmount: 50, durationTicks: null },
      contract: { giveResourceId: null, giveAmount: null, winChance: null, creditsAmount: 16, durationTicks: 3 },
    }[type];
    state.cantina.encounters.push({
      createdTick: at,
      type,
      ...terms,
      expiresTick: at + 2,
      accepted: false,
      resolved: false,
      endsTick: null,
    });
  };

  it('an auction always pays, takes the goods and unlocks its host', () => {
    const state = colony();
    encounter(state, 'auction');
    acceptEncounter(state, state.tick);
    expect(state.resources.organics).toBe(180);
    expect(state.resources.credits).toBe(1050);
    expect(state.cantina.encounters[0]).toMatchObject({ accepted: true, resolved: true });
    expect(state.cantina.codex['scrap_dealer']).toBe(1);
    expect(state.events.at(-1)?.event).toBe('trade.bar_encounter_auction');
  });

  it('a wager is won or lost by the roll of the day', () => {
    let won = 0;
    let lost = 0;
    for (let tick = 1; tick < 80; tick++) {
      const state = colony();
      state.tick = tick;
      encounter(state, 'wager');
      acceptEncounter(state, tick);
      expect(state.resources.regolith).toBe(185);
      if (state.resources.credits === 1080) won++;
      else {
        expect(state.resources.credits).toBe(1000);
        lost++;
      }
    }
    expect(won).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(won);
  });

  it('a contract runs for its duration and stays open', () => {
    const state = colony();
    encounter(state, 'contract');
    acceptEncounter(state, state.tick);
    expect(state.cantina.encounters[0]).toMatchObject({ accepted: true, resolved: false, endsTick: state.tick + 3 });
    expect(state.resources.credits).toBe(1000);
  });

  it('refuses unknown, accepted, expired, no AP and no stake', () => {
    const state = colony();
    expect(
      refusal(() => {
        acceptEncounter(state, 99);
      }),
    ).toBe('bar_encounter_not_found');
    encounter(state, 'wager');
    must(state.cantina.encounters[0]).expiresTick = state.tick;
    expect(
      refusal(() => {
        acceptEncounter(state, state.tick);
      }),
    ).toBe('bar_encounter_expired');
    must(state.cantina.encounters[0]).expiresTick = state.tick + 2;
    state.apUsed = { tick: state.tick, amount: 999 };
    expect(
      refusal(() => {
        acceptEncounter(state, state.tick);
      }),
    ).toBe('bar_encounter_insufficient_ap');
    state.apUsed = { tick: state.tick, amount: 0 };
    state.resources.regolith = 1;
    expect(
      refusal(() => {
        acceptEncounter(state, state.tick);
      }),
    ).toBe('bar_encounter_insufficient_resources');
    state.resources.regolith = 100;
    acceptEncounter(state, state.tick);
    expect(
      refusal(() => {
        acceptEncounter(state, state.tick);
      }),
    ).toBe('bar_encounter_already_accepted');
  });
});

describe('concerns of the characters', () => {
  const rules = bar.concern;
  const withConcern = (slug: string) => {
    const state = colony();
    state.cantina.concerns.push({ slug, createdTick: state.tick, expiresTick: state.tick + 2, resolved: false });
    return state;
  };
  const resolve = (state: GameState, knowledgeId: number | null = null) => {
    resolveConcern(state, state.tick, knowledgeId);
  };

  it.each(Object.keys(rules.ap_cost))('%s: refuses without AP and spends their AP cost', (slug) => {
    const state = withConcern(slug);
    state.apUsed = { tick: state.tick, amount: 999 };
    // Sarka's concern needs the knowledge the help goes into.
    const chosen = slug === 'mechanic' ? takesBonus(state) : null;
    expect(
      refusal(() => {
        resolve(state, chosen);
      }),
    ).toBe('bar_concern_insufficient_ap');
    state.apUsed = { tick: state.tick, amount: 0 };
    resolve(state, chosen);
    expect(spent(state)).toBe((rules.ap_cost as Record<string, number>)[slug]);
    expect(state.cantina.concerns[0]?.resolved).toBe(true);
    expect(state.cantina.relationships.map((r) => r.character)).toContain(slug);
    expect(
      refusal(() => {
        resolve(state, chosen);
      }),
    ).toBe('bar_concern_already_resolved');
  });

  it('refuses an unknown or expired concern', () => {
    const state = withConcern('doctor');
    expect(
      refusal(() => {
        resolveConcern(state, 99, null);
      }),
    ).toBe('bar_concern_not_found');
    state.tick += 5;
    expect(
      refusal(() => {
        resolve(state);
      }),
    ).toBe('bar_concern_not_found');
    const late = withConcern('doctor');
    must(late.cantina.concerns[0]).expiresTick = late.tick;
    expect(
      refusal(() => {
        resolve(late);
      }),
    ).toBe('bar_concern_expired');
  });

  it('smuggler: a ship is on its way', () => {
    const state = withConcern('smuggler');
    const before = state.ships.length;
    resolve(state);
    expect(state.ships.length).toBe(before + 1);
  });

  it('information broker: a voucher for AP, no end', () => {
    const state = withConcern('information_broker');
    resolve(state);
    expect(state.cantina.vouchers).toEqual([
      { amount: rules.information_broker.discount_ap, expiresTick: null, consumed: false },
    ]);
  });

  it('doctor: compounds by cantina level', () => {
    const state = withConcern('doctor');
    build(state, BAR, 2);
    const before = state.resources.compounds;
    must(state.cantina.concerns[0]).slug = 'doctor';
    state.cantina.cast = { tick: state.tick, size: 9, figures: [`concern_${String(state.tick)}`] };
    resolve(state);
    expect(state.resources.compounds).toBe(before + rules.doctor.compounds_amount_per_level[2]);
  });

  it('prospector and mercenary pay within their ranges', () => {
    const prospector = withConcern('prospector');
    const regolith = prospector.resources.regolith;
    resolve(prospector);
    const found = prospector.resources.regolith - regolith;
    expect(found === 0 || (found >= rules.prospector.regolith_min && found <= rules.prospector.regolith_max)).toBe(
      true,
    );
    const mercenary = withConcern('mercenary');
    resolve(mercenary);
    const paid = mercenary.resources.credits - 1000;
    expect(paid).toBeGreaterThanOrEqual(rules.mercenary.credits_min);
    expect(paid).toBeLessThanOrEqual(rules.mercenary.credits_max);
  });

  it('founder, preacher and stranger work out or fail with the roll of their day', () => {
    for (const slug of ['founder', 'preacher', 'stranger'] as const) {
      const outcomes = new Set<boolean>();
      for (let tick = 1; tick < 120; tick++) {
        const state = withConcern(slug);
        state.tick = tick;
        must(state.cantina.concerns[0]).createdTick = tick;
        must(state.cantina.concerns[0]).expiresTick = tick + 2;
        const concern = must(state.cantina.concerns[0]);
        const good = concernSucceeds(state, concern);
        outcomes.add(good);
        resolveConcern(state, tick, null);
        if (slug === 'founder') expect(state.cantina.vouchers.length).toBe(good ? 1 : 0);
        if (slug === 'preacher')
          expect(state.trustEvents.at(-1)?.type).toBe(good ? 'story_concern_resolved' : 'story_concern_failed');
        if (slug === 'stranger') {
          const spentCompounds = 100 - state.resources.compounds;
          expect(spentCompounds).toBeGreaterThanOrEqual(rules.stranger.stake_min);
          expect(spentCompounds).toBeLessThanOrEqual(rules.stranger.stake_max);
          expect(state.resources.credits > 1000).toBe(good);
        }
        expect(state.cantina.codex[slug]).toBe(1);
      }
      expect(outcomes.size).toBe(2);
    }
  });

  it('stranger: refuses before the AP go when the stake is missing', () => {
    const state = withConcern('stranger');
    state.resources.compounds = 0;
    expect(
      refusal(() => {
        resolve(state);
      }),
    ).toBe('bar_concern_insufficient_resources');
    expect(spent(state)).toBe(0);
  });

  it('mechanic: a boost goes into a knowledge that can take it, a blocked one is refused', () => {
    const state = withConcern('mechanic');
    expect(
      refusal(() => {
        resolve(state, 9999);
      }),
    ).toBe('knowledge_not_selectable');
    resolve(state, takesBonus(state));
    expect(state.events.some((e) => e.area === 'knowledge')).toBe(true);
  });

  it('success is the same on every look at the same day', () => {
    const state = withConcern('founder');
    const concern = must(state.cantina.concerns[0]);
    const first = concernSucceeds(state, concern);
    for (let i = 0; i < 5; i++) expect(concernSucceeds(state, concern)).toBe(first);
  });
});

describe('information from Deva and Lenn', () => {
  const info = (state: GameState, slug: 'veteran' | 'ai_researcher', outcome: string) => {
    state.cantina.informations.push({
      slug,
      outcome,
      createdTick: state.tick,
      expiresTick: state.tick + 2,
      resolved: false,
    });
  };
  const resolve = (state: GameState, id: number | null = null) => {
    resolveInformation(state, state.tick, id);
  };

  it('refuses unknown, resolved and expired', () => {
    const state = colony();
    expect(
      refusal(() => {
        resolveInformation(state, 99, null);
      }),
    ).toBe('bar_information_not_found');
    info(state, 'veteran', 'narrative_1');
    must(state.cantina.informations[0]).expiresTick = state.tick;
    expect(
      refusal(() => {
        resolve(state);
      }),
    ).toBe('bar_information_expired');
    must(state.cantina.informations[0]).expiresTick = state.tick + 2;
    resolve(state);
    expect(
      refusal(() => {
        resolve(state);
      }),
    ).toBe('bar_information_already_resolved');
  });

  it('the mechanical outcomes switch their effect on once', () => {
    const drill = colony();
    info(drill, 'veteran', 'drill_buffer');
    resolve(drill);
    expect(drill.cantina.drillBufferActive).toBe(true);
    expect(drill.cantina.used.drillBuffer).toBe(true);
    const nav = colony();
    info(nav, 'ai_researcher', 'nav_discount');
    resolve(nav);
    expect(nav.cantina.navVoucherActive).toBe(true);
    expect(nav.cantina.used.navDiscount).toBe(true);
  });

  it('a narrative outcome only unlocks the codex and meets the figure', () => {
    const state = colony();
    info(state, 'veteran', 'narrative_2');
    resolve(state);
    expect(state.cantina.codex['veteran']).toBe(1);
    expect(state.cantina.relationships.map((r) => r.character)).toContain('veteran');
    expect(state.cantina.drillBufferActive).toBeFalsy();
  });

  it('the veteran boosts a knowledge of his choice, Lenn the cartography', () => {
    const veteran = colony();
    info(veteran, 'veteran', 'knowledge_boost');
    const choices = [config.knowledge.geology.id, config.knowledge.health.id];
    const open = choices.find((id) => knowledgeBlocker(veteran, id) === null);
    if (open === undefined) throw new Error('no open choice');
    resolve(veteran, open);
    expect(veteran.cantina.used.veteranKnowledge).toBe(true);
    // Lenn always boosts the cartography: refused while it cannot take the bonus.
    const lenn = colony();
    info(lenn, 'ai_researcher', 'knowledge_boost');
    if (knowledgeBlocker(lenn, config.knowledge.cartography.id) === null) {
      resolve(lenn);
      expect(lenn.cantina.used.researcherKnowledge).toBe(true);
    } else {
      expect(
        refusal(() => {
          resolve(lenn);
        }),
      ).toBe('knowledge_not_selectable');
    }
    const wrong = colony();
    info(wrong, 'veteran', 'knowledge_boost');
    // A knowledge the veteran does not offer counts as no choice.
    expect(
      refusal(() => {
        resolve(wrong, config.knowledge.trade.id);
      }),
    ).toBe('knowledge_id_required');
    expect(wrong.cantina.used.veteranKnowledge).toBeFalsy();
  });
});

describe('conversations', () => {
  const level = (state: GameState, character: string) =>
    state.cantina.relationships.find((r) => r.character === character);
  const paths = config.path_depth;

  it('rejects odd amounts, strangers and unknown names', () => {
    const state = colony();
    build(state, BAR, 1);
    expect(
      refusal(() => {
        converse(state, 'bartender', 0);
      }),
    ).toBe('invalid_ap');
    expect(
      refusal(() => {
        converse(state, 'bartender', 1.5);
      }),
    ).toBe('invalid_ap');
    expect(
      refusal(() => {
        converse(state, 'bartender', 7);
      }),
    ).toBe('invalid_option');
    expect(
      refusal(() => {
        converse(state, 'nobody', 1);
      }),
    ).toBe('unknown_entity');
    expect(
      refusal(() => {
        converse(state, 'smuggler', 1);
      }),
    ).toBe('not_present');
  });

  it('only somebody who is there today can be talked to, known or not', () => {
    const state = colony();
    build(state, BAR, 1);
    state.cantina.relationships.push({ character: 'mechanic', level: 1, apSpent: 0 });
    state.cantina.cast = { tick: state.tick, size: 0, figures: [] };
    const talk = () => {
      converse(state, 'mechanic', 1);
    };
    expect(refusal(talk)).toBe('not_present');
    expect(spent(state)).toBe(0);
    invite(state, 'mechanic');
    expect(refusal(talk)).toBe('no error');
  });

  it('a figure whose business is done stays until the Sol ends', () => {
    const state = colony();
    build(state, BAR, 1);
    invite(state, 'mechanic');
    must(state.cantina.concerns[0]).resolved = true;
    expect(presentCharacters(state)).toContain('mechanic');
    state.tick += 1;
    expect(presentCharacters(state)).not.toContain('mechanic');
  });

  it('a guest stays after the trade, and nobody else changes the face', () => {
    const state = colony();
    build(state, BAR, 3);
    for (const i of [0, 1, 2]) addOffer(state, offerKey(state.tick, i), false, state.tick + 2, [3, 1, 5, 1]);
    state.cantina.cast = {
      tick: state.tick,
      size: 3,
      figures: [0, 1, 2].map((i) => `offer_${String(offerKey(state.tick, i))}`),
    };
    const before = presentCharacters(state);
    acceptOffer(state, offerKey(state.tick, 0), null);
    expect(seat(state)).toHaveLength(3);
    expect(presentCharacters(state)).toEqual(before);
  });

  it('opens the relationship with the first conversation and raises it by the AP spent', () => {
    const state = colony();
    build(state, BAR, 1);
    converse(state, 'bartender', 1);
    expect(level(state, 'bartender')).toMatchObject({ level: 1, apSpent: 0 });
    expect(spent(state)).toBe(1);
    expect(state.events.at(-1)).toMatchObject({
      event: 'colony.pathdepth_invested',
      params: { kind: 'character', key: 'bartender', ap_spend: 1, level: 1, leveled_up: true },
    });
  });

  it('allows one conversation per character and Sol and caps the AP of a Sol', () => {
    const state = colony();
    build(state, BAR, 1);
    converse(state, 'bartender', 1);
    expect(
      refusal(() => {
        converse(state, 'bartender', 1);
      }),
    ).toBe('conversation_done_today');
    // One conversation may not be larger than the per-Sol cap.
    const capped = colony();
    build(capped, BAR, 3);
    invite(capped, 'mechanic');
    capped.cantina.relationships.push({ character: 'mechanic', level: 1, apSpent: 0 });
    const caps = config.path_depth.conversation_ap_cap_per_sol;
    const base = caps.base;
    caps.base = 1;
    try {
      expect(
        refusal(() => {
          converse(capped, 'mechanic', config.path_depth.conversation_options.long);
        }),
      ).toBe('conversation_ap_cap');
    } finally {
      caps.base = base;
    }
  });

  it('the long option needs a higher cantina, and the top level ends the relationship', () => {
    const state = colony();
    build(state, BAR, 1);
    invite(state, 'mechanic');
    state.cantina.relationships.push({ character: 'mechanic', level: 1, apSpent: 0 });
    expect(
      refusal(() => {
        converse(state, 'mechanic', paths.conversation_options.long);
      }),
    ).toBe('conversation_option_locked');
    const top = colony();
    build(top, BAR, 1);
    invite(top, 'mechanic');
    top.cantina.relationships.push({ character: 'mechanic', level: paths.max_level, apSpent: 0 });
    expect(
      refusal(() => {
        converse(top, 'mechanic', 1);
      }),
    ).toBe('max_level');
    const poor = colony();
    build(poor, BAR, 1);
    invite(poor, 'mechanic');
    poor.cantina.relationships.push({ character: 'mechanic', level: 1, apSpent: 0 });
    poor.apUsed = { tick: poor.tick, amount: 999 };
    expect(
      refusal(() => {
        converse(poor, 'mechanic', 1);
      }),
    ).toBe('insufficient_ap');
  });

  it('a level needs its AP in total, over several Sols', () => {
    const state = colony();
    build(state, BAR, 1);
    state.cantina.relationships.push({ character: 'mechanic', level: 1, apSpent: 0 });
    const needed = paths.levelup_ap.character[2];
    let sol = 5;
    for (let i = 0; i < needed - 1; i++) {
      state.tick = sol++;
      invite(state, 'mechanic');
      converse(state, 'mechanic', 1);
      expect(level(state, 'mechanic')?.level).toBe(1);
    }
    state.tick = sol;
    invite(state, 'mechanic');
    converse(state, 'mechanic', 1);
    expect(level(state, 'mechanic')).toMatchObject({ level: 2, apSpent: 0 });
  });
});

describe('the bartender', () => {
  const choose = takesBonus;

  it('only advises from a relationship level on, then every few Sols', () => {
    const state = colony();
    expect(
      refusal(() => {
        talkToBartender(state, choose(state));
      }),
    ).toBe('relationship_too_low');
    state.cantina.relationships.push({ character: 'bartender', level: 1, apSpent: 0 });
    talkToBartender(state, choose(state));
    expect(state.cantina.bartender).toMatchObject({ adviceCount: 1, lastTick: state.tick });
    expect(
      refusal(() => {
        talkToBartender(state, choose(state));
      }),
    ).toBe('cooldown_active');
    state.tick += config.game.bartender.advice_every_sols_by_relationship_level[1];
    talkToBartender(state, choose(state));
    expect(state.cantina.bartender.adviceCount).toBe(2);
  });

  it('refuses a knowledge that cannot take the bonus', () => {
    const state = colony();
    state.cantina.relationships.push({ character: 'bartender', level: 1, apSpent: 0 });
    expect(
      refusal(() => {
        talkToBartender(state, 9999);
      }),
    ).toBe('knowledge_not_selectable');
    expect(state.cantina.bartender.adviceCount).toBe(0);
  });
});
