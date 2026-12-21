// The game's tunable values; canonical source of truth (the GDD follows it, see docs/game-reference.md).
import advisors from './config/advisors.ts';
import buildings from './config/buildings.ts';
import characters from './config/characters.ts';
import game from './config/game.ts';
import knowledge from './config/knowledge.ts';
import missions from './config/missions.ts';
import pathDepth from './config/path_depth.ts';
import researches from './config/researches.ts';
import ships from './config/ships.ts';
import tileTypes from './config/tile_types.ts';
import cantinaHotspots from './cantina_hotspots.json' with { type: 'json' };

export default {
  game,
  buildings,
  advisors,
  knowledge,
  missions,
  path_depth: pathDepth,
  ships,
  researches,
  characters,
  tile_types: tileTypes,
  cantina_hotspots: cantinaHotspots,
};
