// Port of CantinaPresenceService: who sits in the cantina today.
import { config } from '../data.ts';
import { crc32, reduceSeed } from '../rng.ts';
import type { GameState } from '../state.ts';
import { openEncounter, storyFigure } from './cantina.ts';
import { levelOf } from './economy.ts';
import { BAR } from './ids.ts';

/** Places guest offers are laid out on, in order. */
export const OFFER_SPOTS = ['spot_1', 'spot_2', 'spot_3', 'spot_4', 'spot_5'];
const ENCOUNTER_CHARACTERS: Record<string, string | null> = { wager: 'gambler', auction: 'scrap_dealer' };

interface Figure {
  slug: string | null;
  /** Names the figure for the seeded draw. */
  draw: string;
}

const seedText = (state: GameState): string => reduceSeed(BigInt(state.seed)).toString();

/** The character who takes this spot in this run. */
export function spotCharacter(state: GameState, spot: string): string | null {
  const hotspots: Partial<Record<string, { characters?: string[] }>> = config.cantina_hotspots;
  const choices = hotspots[spot]?.characters ?? [];
  return choices[crc32(seedText(state) + spot) % choices.length] ?? null;
}

function figures(state: GameState): Map<string, Figure> {
  const { tick, cantina } = state;
  const all = new Map<string, Figure>();
  const merchant = () => all.set('merchant', { slug: null, draw: 'merchant' });
  if (state.merchant.visits.some((v) => v.tickStart <= tick && v.tickEnd >= tick)) merchant();

  const characters: Partial<Record<string, { game_role?: string }>> = config.characters;
  cantina.offers
    .filter((o) => o.expiresTick > tick)
    .forEach((offer, index) => {
      if (offer.accepted) return;
      if (offer.fromMerchant) {
        merchant();
        return;
      }
      const slug = spotCharacter(state, OFFER_SPOTS[index % OFFER_SPOTS.length] ?? '');
      const speaks = slug !== null && characters[slug] !== undefined && characters[slug].game_role !== 'story_hook';
      all.set(`offer_${String(offer.rollKey)}`, {
        slug: speaks ? slug : null,
        draw: `offer:${String(offer.rollKey)}`,
      });
    });

  const encounter = cantina.encounters.filter(openEncounter(tick)).at(-1);
  if (encounter) {
    all.set(`encounter_${String(encounter.createdTick)}`, {
      slug: ENCOUNTER_CHARACTERS[encounter.type] ?? null,
      draw: `encounter:${String(encounter.expiresTick)}`,
    });
  }
  const story = storyFigure(state);
  if (story !== null) all.set(`story_${story}`, { slug: story, draw: `story:${story}` });
  const concern = cantina.concerns.filter((c) => !c.resolved && c.expiresTick > tick).at(-1);
  if (concern) {
    all.set(`concern_${String(concern.createdTick)}`, {
      slug: concern.slug,
      draw: `concern:${String(concern.createdTick)}`,
    });
  }
  const information = cantina.informations.filter((c) => !c.resolved && c.expiresTick > tick).at(-1);
  if (information) {
    all.set(`information_${String(information.createdTick)}`, {
      slug: information.slug,
      draw: `information:${String(information.createdTick)}`,
    });
  }
  return all;
}

/**
 * The figures of this Sol: a few of them, the merchant first, the rest by chance. Stored per Sol, so
 * nobody moves up when a figure is done. Without a cantina there is no cast.
 */
export function seat(state: GameState): string[] {
  if (levelOf(state, BAR) < 1) return [];
  const { tick, cantina } = state;
  const stored = cantina.cast?.tick === tick ? cantina.cast : null;
  const { min, max } = config.game.bar.guests_per_sol;
  const size = stored?.size ?? min + (crc32(`${seedText(state)}:size:${String(tick)}`) % (max - min + 1));
  const cast = stored?.figures ?? [];
  const all = figures(state);
  const waiting = [...all.keys()].filter((key) => !cast.includes(key));
  if (stored && (cast.length >= size || waiting.length === 0)) return cast;

  const rank = (key: string) => crc32(`${seedText(state)}:${String(tick)}:${all.get(key)?.draw ?? ''}`);
  waiting.sort((a, b) => Number(a !== 'merchant') - Number(b !== 'merchant') || rank(a) - rank(b));
  const next = [...cast, ...waiting.slice(0, Math.max(0, size - cast.length))];
  cantina.cast = { tick, size, figures: next };
  return next;
}

/** Whether a figure may act today. */
export const present = (state: GameState, key: string): boolean => levelOf(state, BAR) < 1 || seat(state).includes(key);

/** Tomas and the characters of today's cast. */
export function presentCharacters(state: GameState): string[] {
  if (levelOf(state, BAR) < 1) return [];
  const all = figures(state);
  return ['bartender', ...seat(state).flatMap((key) => all.get(key)?.slug ?? [])];
}
