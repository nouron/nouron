// What a hired advisor has to say when their path building holds the player back. Advice only: no AP, no bonus.
import { buildingById, config, researches } from '../data.ts';
import type { GameState } from '../state.ts';
import { advisorId, isLocked } from './ap.ts';
import { freeSupply, levelOf } from './economy.ts';
import { BAR, COMMAND_CENTER, HANGAR, SCIENCELAB } from './ids.ts';
import { isRevealed } from './objectives.ts';

type Translate = (key: string, params?: Record<string, string | number>) => string;
type Speaker = 'scientist' | 'pilot' | 'trader';

export interface Advice {
  advisor: Speaker;
  /** Also the hint key that is ticked off once read. */
  key: string;
  text: string;
}

const RESEARCH_TASKS = ['task_research_lead', 'task_research_breadth'];

/** Kinds of mission a ship class can fly; with `without`, only those the other class cannot. */
const missionKinds = (ship: string, without?: string): number =>
  Object.values(config.missions.catalog).filter((m) => {
    const ships: readonly string[] = m.ships;
    return ships.includes(ship) && !(without !== undefined && ships.includes(without));
  }).length;

/** The buildings (with their field) that open further knowledge, while the open fields cannot reach `target`. */
function missingFields(state: GameState, target: number, t: Translate): string[] {
  const excluded: readonly string[] = config.game.run.tasks.task_research_breadth.excluded;
  const fields = Object.entries(config.knowledge).flatMap(([key, entry]) => {
    const research = researches.find((r) => r.id === entry.id);
    if (!research || excluded.includes(key)) return [];
    const open = levelOf(state, research.requiredBuildingId) >= research.requiredBuildingLevel;
    return [{ key, research, open, max: Object.keys(entry.levelup_costs).length }];
  });
  const reachable = fields.filter((f) => f.open).reduce((sum, f) => sum + f.max, 0);
  if (reachable >= target) return [];
  return fields
    .filter((f) => !f.open)
    .map(
      ({ key, research }) =>
        `${t(`techtree.${buildingById(research.requiredBuildingId).name}`)} (${t(`techtree.knowledge_${key}`)})`,
    );
}

/** At most one piece of advice per advisor; what an open objective needs goes first. */
export function adviceList(state: GameState, t: Translate): Advice[] {
  if (state.run.status !== 'active') return [];
  const rules = config.game.onboarding.advice;
  const sol = state.tick + 1; // as the player counts
  const hired = (key: Speaker) => state.advisors.some((a) => a.personellId === advisorId(key) && !isLocked(state, a));
  const open = (task: string) =>
    state.run.objectives.find((o, i) => o.taskKey === task && o.completedAt === null && isRevealed(state, o, i));

  /** The building stands below `target` and nobody is working on it. */
  const stuck = (id: number, target: number) => {
    const b = state.buildings.find((x) => x.buildingId === id && x.level >= 1);
    return b !== undefined && b.level < target && b.apSpent === 0;
  };
  const general = (id: number) => {
    const placed = state.buildings.find((b) => b.buildingId === id)?.placedAtTick ?? 0;
    return (
      sol >= rules.from_sol &&
      sol <= rules.general_until_sol &&
      state.tick - placed >= rules.min_age_sols &&
      stuck(id, 2)
    );
  };
  const say = (advisor: Speaker, key: string, params = {}, upgrade?: { id: number; target: number }): Advice => {
    const parts = [t(`advisors.${key}`, params)];
    if (upgrade) {
      const cc = upgrade.target - config.game.building_cc_level_offset;
      const colonists = buildingById(upgrade.id).supplyCost;
      if (levelOf(state, COMMAND_CENTER) < cc) parts.push(t('advisors.advice_first_cc', { level: cc }));
      else if (freeSupply(state) < colonists) parts.push(t('advisors.advice_first_colonists', { count: colonists }));
    }
    return { advisor, key, text: parts.join(' ') };
  };

  const consul = (): Advice | null => {
    if (sol >= rules.objective_from_sol && open('task_cantina_circle') && stuck(BAR, 3))
      return say('trader', 'advice_circle', {}, { id: BAR, target: 3 });
    return general(BAR) ? say('trader', 'advice_cantina', {}, { id: BAR, target: 2 }) : null;
  };
  const analyst = (): Advice | null => {
    const breadth = open('task_research_breadth');
    const missing = breadth && sol >= rules.from_sol ? missingFields(state, breadth.target, t) : [];
    if (missing.length > 0) return say('scientist', 'advice_subjects', { buildings: missing.join(', ') });
    const levels = Math.max(0, ...RESEARCH_TASKS.map(open).map((o) => (o ? o.target - o.current : 0)));
    return sol >= rules.objective_from_sol && levels >= rules.lab_min_open_levels && stuck(SCIENCELAB, 3)
      ? say('scientist', 'advice_lab', {}, { id: SCIENCELAB, target: 3 })
      : null;
  };
  const pilot = (): Advice | null => {
    const variety = open('task_mission_variety');
    if (variety && sol >= rules.from_sol && stuck(HANGAR, 2)) {
      const params = {
        drone: missionKinds('drone'),
        target: variety.target,
        freighter: missionKinds('freighter', 'drone'),
      };
      return say('pilot', 'advice_missions', params, { id: HANGAR, target: 2 });
    }
    return general(HANGAR) ? say('pilot', 'advice_hangar', {}, { id: HANGAR, target: 2 }) : null;
  };

  const speakers: [Speaker, () => Advice | null][] = [
    ['scientist', analyst],
    ['pilot', pilot],
    ['trader', consul],
  ];
  return speakers.flatMap(([key, advice]) => (hired(key) ? (advice() ?? []) : []));
}
