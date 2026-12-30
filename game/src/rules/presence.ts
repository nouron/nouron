// Who sits in the cantina today.
import { config } from '../data.ts';
import { crc32, reduceSeed } from '../rng.ts';
import type { GameState } from '../state.ts';
import { openEncounter, storyFigure } from './cantina.ts';
import { levelOf, workingLevel } from './economy.ts';
import { BAR } from './ids.ts';

/** Places guest offers are laid out on, in order. */
export const OFFER_SPOTS = ['spot_1', 'spot_2', 'spot_3', 'spot_4', 'spot_5'];
const ENCOUNTER_CHARACTERS: Record<string, string | null> = { wager: 'gambler', auction: 'scrap_dealer' };

const seedText = (state: GameState): string => reduceSeed(BigInt(state.seed)).toString();

/** The character who takes this spot in this run. */
export function spotCharacter(state: GameState, spot: string): string | null {
  const hotspots: Partial<Record<string, { characters?: string[] }>> = config.cantina_hotspots;
  const choices = hotspots[spot]?.characters ?? [];
  return choices[crc32(seedText(state) + spot) % choices.length] ?? null;
}

/** Everybody with open business: figure key → name for the seeded draw. */
function figures(state: GameState): Map<string, string> {
  const { tick, cantina } = state;
  const all = new Map<string, string>();
  const merchant = () => all.set('merchant', 'merchant');
  if (state.merchant.visits.some((v) => v.tickStart <= tick && v.tickEnd >= tick)) merchant();

  for (const offer of cantina.offers) {
    if (offer.accepted || offer.expiresTick <= tick) continue;
    if (offer.fromMerchant) merchant();
    else all.set(`offer_${String(offer.rollKey)}`, `offer:${String(offer.rollKey)}`);
  }

  const encounter = cantina.encounters.filter(openEncounter(tick)).at(-1);
  if (encounter) {
    all.set(`encounter_${String(encounter.createdTick)}`, `encounter:${String(encounter.expiresTick)}`);
  }
  const story = storyFigure(state);
  if (story !== null) all.set(`story_${story}`, `story:${story}`);
  const concern = cantina.concerns.filter((c) => !c.resolved && c.expiresTick > tick).at(-1);
  if (concern) all.set(`concern_${String(concern.createdTick)}`, `concern:${String(concern.createdTick)}`);
  const information = cantina.informations.filter((c) => !c.resolved && c.expiresTick > tick).at(-1);
  if (information) {
    all.set(`information_${String(information.createdTick)}`, `information:${String(information.createdTick)}`);
  }
  return all;
}

/** The character behind a figure key, also once its business is done. */
function characterOf(state: GameState, key: string): string | null {
  const { cantina, tick } = state;
  const at = key.indexOf('_');
  const id = key.slice(at + 1);
  switch (key.slice(0, at)) {
    case 'offer': {
      const index = cantina.offers.filter((o) => o.expiresTick > tick).findIndex((o) => String(o.rollKey) === id);
      if (index < 0) return null;
      const slug = spotCharacter(state, OFFER_SPOTS[index % OFFER_SPOTS.length] ?? '');
      const characters: Partial<Record<string, { game_role?: string }>> = config.characters;
      const role = slug === null ? undefined : characters[slug]?.game_role;
      return role === undefined || role === 'story_hook' ? null : slug;
    }
    case 'encounter':
      return ENCOUNTER_CHARACTERS[cantina.encounters.find((e) => String(e.createdTick) === id)?.type ?? ''] ?? null;
    case 'story':
    case 'friend':
      return id;
    case 'concern':
      return cantina.concerns.find((c) => String(c.createdTick) === id)?.slug ?? null;
    case 'information':
      return cantina.informations.find((c) => String(c.createdTick) === id)?.slug ?? null;
    default:
      return null; // the merchant is no character
  }
}

/** The friend who drops by today without any business, if one does. */
function visitingFriend(state: GameState, seated: string[]): string | null {
  const { min_level: minLevel, chance_pct: chance } = config.game.bar.friend_visit;
  const draw = (salt: string) => crc32(`${seedText(state)}:friend:${salt}:${String(state.tick)}`);
  if (draw('visit') % 100 >= chance) return null;
  const here = seated.map((key) => characterOf(state, key));
  const friends = state.cantina.relationships
    .filter((r) => r.level >= minLevel && r.character !== 'bartender' && !here.includes(r.character))
    .map((r) => r.character)
    .sort();
  return friends[draw('who') % friends.length] ?? null;
}

/**
 * The figures of this Sol: a few of them, the merchant first, the rest by chance, and sometimes a
 * friend on an extra seat. Stored per Sol, so nobody moves up when a figure is done. Without a
 * working cantina there is no cast.
 */
export function seat(state: GameState): string[] {
  if (workingLevel(state, BAR) < 1) return [];
  const { tick, cantina } = state;
  const stored = cantina.cast?.tick === tick ? cantina.cast : null;
  const { min, max } = config.game.bar.guests_per_sol;
  const size = stored?.size ?? min + (crc32(`${seedText(state)}:size:${String(tick)}`) % (max - min + 1));
  const cast = stored?.figures ?? [];
  const all = figures(state);
  const waiting = [...all.keys()].filter((key) => !cast.includes(key));
  if (stored && (cast.length >= size || waiting.length === 0)) return cast;

  const rank = (key: string) => crc32(`${seedText(state)}:${String(tick)}:${all.get(key) ?? ''}`);
  waiting.sort((a, b) => Number(a !== 'merchant') - Number(b !== 'merchant') || rank(a) - rank(b));
  const next = [...cast, ...waiting.slice(0, Math.max(0, size - cast.length))];
  const friend = stored ? null : visitingFriend(state, next);
  if (friend !== null) next.push(`friend_${friend}`);
  cantina.cast = { tick, size: friend === null ? size : size + 1, figures: next };
  return next;
}

/** Whether a figure may act today. */
export const present = (state: GameState, key: string): boolean => levelOf(state, BAR) < 1 || seat(state).includes(key);

/** Tomas and the characters of today's cast; they stay until the Sol ends. */
export function presentCharacters(state: GameState): string[] {
  if (workingLevel(state, BAR) < 1) return [];
  return [...new Set(['bartender', ...seat(state).flatMap((key) => characterOf(state, key) ?? [])])];
}
