// The bot spends spare Regolith on levels when the building objective asks for them.
import { describe, expect, it } from 'vitest';
import { playSol } from '../bot/loop.ts';
import { namedProfile } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import { utilityRules } from '../bot/utility.ts';

/** Building levels 20 Sols after a grown colony got `task` as its only open card. */
async function levels(task: string, target: number, profile: string) {
  const bot = await BotSession.boot(8, namedProfile(profile, 'cantina', 'utility'));
  const rules = utilityRules(bot);
  const playTo = async (tick: number) => {
    while (bot.active && bot.state.tick < tick) {
      await playSol(bot, rules);
      await bot.nextSol();
    }
  };
  await playTo(45);
  const [card] = bot.state.run.objectives;
  if (!card || !bot.active) throw new Error('the run ended early');
  Object.assign(card, { taskKey: task, target, current: 0, completedAt: null });
  bot.state.run.objectives = [card];
  bot.state.resources.regolith = 600;
  await bot.persist();
  await playTo(65);
  return bot.state.buildings.reduce((sum, b) => sum + b.level, 0);
}

describe('the building objective', () => {
  it.each(['focus', 'default'])('makes %s build more than without it', async (profile) => {
    const without = await levels('task_trade_volume', 99, profile);
    expect(await levels('task_engineering_output', 35, profile)).toBeGreaterThan(without);
  });

  it('does not concern a player who ignores the cards', async () => {
    const without = await levels('task_trade_volume', 99, 'aimless');
    expect(await levels('task_engineering_output', 35, 'aimless')).toBe(without);
  });
});
