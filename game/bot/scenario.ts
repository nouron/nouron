// Save files for manual testing, loaded on the settings screen:
//   npm run scenario -- phase2 [--opening=labor|hangar|cantina] [--seed=1] [--out=dir]
// The bot plays up to the wanted point, so the state is one the rules really produce and never
// goes stale; only what a bot cannot reach on purpose is edited afterwards.
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseSession, type Session } from '../src/api/session.ts';
import { config } from '../src/data.ts';
import { BIO_FACILITY } from '../src/rules/ids.ts';
import { foodNeed } from '../src/rules/tick.ts';
import type { GameState } from '../src/state.ts';
import { playSol } from './loop.ts';
import { namedProfile, type Opening } from './profile.ts';
import { BotSession } from './session.ts';
import { utilityRules } from './utility.ts';

export const SCENARIOS = ['fresh', 'pre-phase2', 'phase2', 'near-deadline', 'near-fail-trust', 'objectives-done'];

interface Options {
  opening?: Opening;
  seed?: number;
}

/** A bot that played until `done`; also the save from before its last Sol change. */
async function playUntil(done: (state: GameState) => boolean, seed: number, profile: string, opening: Opening) {
  const bot = await BotSession.boot(seed, namedProfile(profile, opening, 'utility'));
  const rules = utilityRules(bot);
  let before = bot.saved;
  while (bot.active && !done(bot.state)) {
    await playSol(bot, rules);
    before = bot.saved;
    await bot.nextSol();
  }
  return { bot, before };
}

async function phase2(seed: number, opening: Opening): Promise<string> {
  let start: number | null = null;
  const { bot } = await playUntil(
    (s) => s.run.phase === 2 && s.tick >= (start ??= s.tick) + 3,
    seed,
    'default',
    opening,
  );
  if (!bot.active || bot.state.run.phase !== 2) throw new Error(`seed ${seed} does not reach phase 2`);
  return bot.saved;
}

function edit(save: string, change: (state: GameState) => void): string {
  const session: Session = parseSession(save);
  if (!session.run) throw new Error('no run');
  change(session.run.state);
  return JSON.stringify(session);
}

export async function scenario(name: string, { opening = 'hangar', seed = 1 }: Options = {}): Promise<string> {
  switch (name) {
    case 'fresh':
      return (await BotSession.boot(seed, namedProfile('default', opening, 'utility'))).saved;
    case 'pre-phase2': {
      const { bot, before } = await playUntil((s) => s.run.phase === 2, seed, 'default', opening);
      if (bot.state.run.phase !== 2) throw new Error(`seed ${seed} does not reach phase 2`);
      return before;
    }
    case 'phase2':
      return phase2(seed, opening);
    case 'near-deadline': {
      // Many runs are won or lost earlier: take the next seed that is still going.
      const wanted = config.game.run.tick_limit - 5;
      for (let next = seed; next < seed + 20; next++) {
        const { bot } = await playUntil((s) => s.tick >= wanted, next, 'aimless', opening);
        if (bot.active) return bot.saved;
      }
      throw new Error(`no run from seed ${seed} to ${seed + 19} lasts until Sol ${wanted + 1}`);
    }
    case 'near-fail-trust':
      // No farm and food for less than a third of the colonists: hunger does the rest.
      return edit(await phase2(seed, opening), (state) => {
        state.buildings = state.buildings.filter((b) => b.buildingId !== BIO_FACILITY);
        state.resources.organics = Math.round(foodNeed(state) * 0.3);
        // The penalty grows with the Sols in a row, so the hunger has to be there already.
        state.hunger = { streak: 4, unfed: foodNeed(state), need: foodNeed(state) };
      });
    case 'objectives-done':
      // Two of three cards win a run, so this is the Sol before the end.
      return edit(await phase2(seed, opening), (state) => {
        for (const objective of state.run.objectives.slice(0, 2)) {
          Object.assign(objective, { current: objective.target, streak: objective.target, completedAt: state.tick });
          objective.best = objective.target;
        }
      });
    default:
      throw new Error(`unknown scenario: ${name}; one of ${SCENARIOS.join(', ')}`);
  }
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      opening: { type: 'string', default: 'hangar' },
      seed: { type: 'string', default: '1' },
      out: { type: 'string', default: '../storage/scenarios' },
    },
  });
  const [name = ''] = positionals;
  const save = await scenario(name, { opening: values.opening as Opening, seed: Number(values.seed) });
  mkdirSync(values.out, { recursive: true });
  const file = `${values.out}/${name}-${values.opening}-${values.seed}.json`;
  writeFileSync(file, save);
  console.log(file);
}
