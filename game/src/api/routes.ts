import type { Routes } from './index.ts';
import { actionRoutes } from './actions.ts';
import { colonyRoutes } from './colony.ts';
import { lobbyRoutes } from './lobby.ts';
import { shellRoutes } from './shell.ts';

export const routes: Routes = { ...shellRoutes, ...colonyRoutes, ...actionRoutes, ...lobbyRoutes };
