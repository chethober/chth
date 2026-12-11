import { Hono } from 'hono';
import { mountModuleRoutes, type MountedModule } from '@chth/module-sdk';
import type { TenantEnv } from '../env.ts';
import { createBookingRouter } from './booking.ts';
import { createCafeMenuRouter } from './cafe-menu.ts';
import { createGymRouter } from './gym.ts';
import { verticalModules } from './verticals.ts';

/**
 * Host routers. Storefront routes now live in `@chth/module-store` and are
 * mounted onto a blank Hono router via `mountModuleRoutes`.
 */
export function createVerticalMounts(): MountedModule[] {
  const [cafe, gym, service, store] = verticalModules;
  return [
    { module: cafe, router: createCafeMenuRouter() },
    { module: gym, router: createGymRouter() },
    { module: service, router: createBookingRouter() },
    { module: store, router: new Hono<TenantEnv>() },
  ];
}

export function mountVerticalModules(app: { route(path: string, router: unknown): unknown }): string[] {
  return mountModuleRoutes(app, createVerticalMounts());
}
