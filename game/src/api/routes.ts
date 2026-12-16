import type { Routes } from './index.ts';
import { colonyRoutes } from './colony.ts';
import { shellRoutes } from './shell.ts';

export const routes: Routes = { ...shellRoutes, ...colonyRoutes };
