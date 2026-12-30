// The bot spends spare Regolith on levels when the building objective asks for them.
import { describe, expect, it } from 'vitest';
import { repairBeforeStorm, secureCandidate } from '../bot/legacy.ts';
import { playSol } from '../bot/loop.ts';
import { namedProfile } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import { utilityRules } from '../bot/utility.ts';
import { config } from '../src/data.ts';
import { BIO_FACILITY, HOUSING, SCIENCELAB } from '../src/rules/ids.ts';
import { organicsBalance } from '../src/rules/tick.ts';

/** The colony `sols` Sols after it got `task` as its only open card at Sol `from`. */
async function colony(
  task: string,
  target: number,
  profile: string,
  from = 45,
  sols = 20,
  seed = 8,
  trust: number[] = [],
) {
  const bot = await BotSession.boot(seed, namedProfile(profile, 'cantina', 'utility'));
  const rules = utilityRules(bot);
  const playTo = async (tick: number) => {
    while (bot.active && bot.state.tick < tick) {
      await playSol(bot, rules);
      await bot.nextSol();
      trust.push(bot.state.resources.trust);
    }
  };
  await playTo(from);
  const [card] = bot.state.run.objectives;
  if (!card || !bot.active) throw new Error('the run ended early');
  Object.assign(card, { taskKey: task, target, current: 0, completedAt: null });
  bot.state.run.objectives = [card];
  bot.state.resources.regolith = 600;
  await bot.persist();
  await playTo(from + sols);
  return bot.state;
}

const levels = async (...args: Parameters<typeof colony>) =>
  (await colony(...args)).buildings.reduce((sum, b) => sum + b.level, 0);

describe('the building objective', () => {
  it.each(['focus', 'default'])('makes %s build more than without it', async (profile) => {
    // Two maps: on a single one the levels can tie by chance.
    const total = async (task: string, target: number) =>
      (await levels(task, target, profile, 45, 20, 8)) + (await levels(task, target, profile, 45, 20, 9));
    expect(await total('task_engineering_output', 35)).toBeGreaterThan(await total('task_trade_volume', 99));
  });

  it('does not concern a player who ignores the cards', async () => {
    const without = await levels('task_trade_volume', 99, 'aimless');
    expect(await levels('task_engineering_output', 35, 'aimless')).toBe(without);
  });
});

describe('the self-sufficiency objective', () => {
  it.each(['focus', 'default'])('makes %s grow to the size that counts, and no further than it can feed', async (p) => {
    const { harvest, need } = organicsBalance(await colony('task_self_sufficiency', 99, p, 25, 25));
    expect(need).toBeGreaterThanOrEqual(config.game.run.tasks.task_self_sufficiency.min_fed);
    expect(harvest).toBeGreaterThanOrEqual(need);
  });
  it('secures the farm and the housing first when a storm comes', async () => {
    const bot = await BotSession.boot(8, namedProfile('focus', 'labor', 'utility'));
    const rules = utilityRules(bot);
    while (bot.active && bot.state.tick < 30) {
      await playSol(bot, rules);
      await bot.nextSol();
    }
    const { state } = bot;
    const [card] = state.run.objectives;
    if (!card) throw new Error('no objective');
    state.run.objectives = [card];
    state.events.push({ tick: state.tick, area: 'encounter', event: 'encounter.storm_warning' });
    // The lab is the most worn, so it goes first unless the harvest matters.
    for (const b of state.buildings) b.statusPoints = b.buildingId === SCIENCELAB ? 10 : 19;
    const first = () => secureCandidate(bot)?.building_id;
    Object.assign(card, { taskKey: 'task_trade_volume', completedAt: null });
    expect(first()).toBe(SCIENCELAB);
    card.taskKey = 'task_self_sufficiency';
    expect(first()).toBe(BIO_FACILITY);
    state.buildings = state.buildings.filter((b) => b.buildingId !== BIO_FACILITY);
    expect(first()).toBe(HOUSING);
  });
});

describe('the prosperity objective', () => {
  it.each(['focus', 'default'])('makes %s raise the trust', async (profile) => {
    // The average over the Sols with the card, on two maps: a single Sol is up to chance.
    const total = async (task: string) => {
      const perMap = [7, 8].map(async (seed) => {
        const trust: number[] = [];
        await colony(task, 99, profile, 30, 30, seed, trust);
        return trust.slice(30).reduce((sum, t) => sum + t, 0);
      });
      return (await Promise.all(perMap)).reduce((sum, t) => sum + t, 0);
    };
    expect(await total('task_colony_prosperity')).toBeGreaterThan(await total('task_trade_volume'));
  });
});

describe('an announced storm', () => {
  const worn = async (profile: string) => {
    const bot = await BotSession.boot(8, namedProfile(profile, 'labor', 'utility'));
    const { state } = bot;
    state.events.push({ tick: state.tick, area: 'encounter', event: 'encounter.storm_warning' });
    state.resources.regolith = 100;
    for (const b of state.buildings) Object.assign(b, { level: Math.max(1, b.level), statusPoints: 20 });
    const housing = state.buildings.find((b) => b.buildingId === HOUSING);
    if (!housing) throw new Error('no housing');
    return { bot, housing };
  };

  it('makes a planning bot repair what would lose a level', async () => {
    const { bot, housing } = await worn('focus');
    expect(repairBeforeStorm(bot)).toBeNull();
    housing.statusPoints = 13;
    expect(repairBeforeStorm(bot)?.buildingId).toBe(HOUSING);
    bot.state.events = [];
    expect(repairBeforeStorm(bot)).toBeNull();
  });

  it('is left to chance by a player who does not plan', async () => {
    const { bot, housing } = await worn('aimless');
    housing.statusPoints = 13;
    expect(repairBeforeStorm(bot)).toBeNull();
  });
});
