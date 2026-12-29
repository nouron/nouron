// The bot leaves the edge of the map alone as long as it has regolith to work with.
import { describe, expect, it } from 'vitest';
import { exploreCandidate } from '../bot/legacy.ts';
import { namedProfile } from '../bot/profile.ts';
import { play } from '../bot/loop.ts';
import { BotSession } from '../bot/session.ts';
import { utilityRules } from '../bot/utility.ts';
import { freeZoneTile } from '../bot/world.ts';

/** Everything but the scenery is explored; `regolith` says whether a free deposit is left. */
async function atTheEdge(regolith: boolean) {
  const bot = await BotSession.boot(7, namedProfile('default', 'cantina', 'utility'));
  for (const tile of bot.state.tiles) {
    tile.isExplored = !tile.isScenery;
    tile.resourceAmount = 0;
  }
  const [deposit] = bot.state.tiles.filter((t) => !t.isScenery && !t.isColonyZone);
  if (regolith && deposit) Object.assign(deposit, { tileType: 'regolith_medium', resourceAmount: 40 });
  return bot;
}

describe('exploring the edge of the map', () => {
  it('waits while a free deposit is known', async () => {
    expect(exploreCandidate(await atTheEdge(true))).toBeNull();
  });

  it('starts when there is none left', async () => {
    expect(exploreCandidate(await atTheEdge(false))?.isScenery).toBe(true);
  });
});

describe('the first Sols', () => {
  it.each(['aimless', 'default', 'focus'])('%s raises the mandatory buildings before it looks around', async (name) => {
    const starts: number[] = [];
    for (const seed of [1, 2, 3, 4, 5]) {
      const bot = await BotSession.boot(seed, namedProfile(name, 'labor', 'utility'));
      await play(bot, utilityRules(bot), 14);
      starts.push(bot.state.run.phase2StartTick ?? 99);
    }
    // Counted from 0. A person who knows the basics gets there on 7 (Sol 8 on screen).
    expect(starts.sort((a, b) => a - b)[2]).toBeLessThanOrEqual(8);
  });
});

it('the bot never picks a hazard zone or a tile under fog as a building site', async () => {
  const bot = await BotSession.boot(7, namedProfile('focus', 'cantina', 'utility'));
  const site = freeZoneTile(bot);
  if (!site) throw new Error('no site');
  const isSite = () => freeZoneTile(bot) === site;
  site.tileType = 'terrain_hazard';
  expect(isSite()).toBe(false);
  Object.assign(site, { tileType: 'terrain_empty', isExplored: false });
  expect(isSite()).toBe(false);
  site.isExplored = true;
  expect(isSite()).toBe(true);
});
