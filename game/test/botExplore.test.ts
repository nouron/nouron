// The bot leaves the edge of the map alone as long as it has regolith to work with.
import { describe, expect, it } from 'vitest';
import { exploreCandidate } from '../bot/legacy.ts';
import { namedProfile } from '../bot/profile.ts';
import { BotSession } from '../bot/session.ts';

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
