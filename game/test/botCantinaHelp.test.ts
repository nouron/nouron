// The bot only asks for help the rules accept: a knowledge the helper offers and the colony can take.
import { describe, expect, it } from 'vitest';
import { barConcern, barInformation } from '../bot/legacy.ts';
import { namedProfile } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';
import { config } from '../src/data.ts';

const boot = () => BotSession.boot(7, namedProfile('default', 'cantina', 'utility'));
const known = (researchId: number, level: number) => ({ researchId, level, apSpent: 0, statusPoints: 20 });

describe("Deva's boost", () => {
  const offered = [config.knowledge.geology.id, config.knowledge.health.id] as number[];

  it('goes into one of her two knowledges, not just the weakest one', async () => {
    const bot = await boot();
    bot.state.knowledge = offered.map((id) => known(id, 1));
    bot.state.cantina.informations.push({
      slug: 'veteran',
      outcome: 'knowledge_boost',
      createdTick: 0,
      expiresTick: bot.state.tick + 2,
      resolved: false,
    });
    expect(offered).toContain((await barInformation(bot))?.knowledgeId);
  });
});

describe("Sarka's concern", () => {
  it('is left alone when no knowledge can take the help', async () => {
    const bot = await boot();
    bot.state.knowledge = Object.values(config.knowledge).map((k) => known(k.id, 5));
    bot.state.cantina.concerns.push({
      slug: 'mechanic',
      createdTick: 0,
      expiresTick: bot.state.tick + 2,
      resolved: false,
    });
    expect(await barConcern(bot)).toBeNull();
  });
});
