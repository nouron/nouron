import type { Routes } from './index.ts';
import { actionRoutes } from './actions.ts';
import { cantinaViewRoutes } from './cantina.ts';
import { cantinaCommandRoutes } from './cantinaCommands.ts';
import { logRoutes } from './log.ts';
import { advisorRoutes } from './advisors.ts';
import { commandCenterRoutes } from './commandCenter.ts';
import { hangarRoutes } from './hangar.ts';
import { nexusDbRoutes } from './nexusDb.ts';
import { settingsRoutes } from './settings.ts';
import { techtreeRoutes } from './techtree.ts';
import { colonyRoutes } from './colony.ts';
import { lobbyRoutes } from './lobby.ts';
import { shellRoutes } from './shell.ts';

export const routes: Routes = {
  ...shellRoutes,
  ...colonyRoutes,
  ...actionRoutes,
  ...lobbyRoutes,
  ...advisorRoutes,
  ...techtreeRoutes,
  ...commandCenterRoutes,
  ...hangarRoutes,
  ...nexusDbRoutes,
  ...settingsRoutes,
  ...cantinaViewRoutes,
  ...cantinaCommandRoutes,
  ...logRoutes,
};
