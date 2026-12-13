import { Hono } from 'hono';
import { mountModuleRoutes, type MountedModule } from '@chth/module-sdk';
import type { TenantEnv } from '../env.ts';
import { createCafeMenuRouter } from './cafe-menu.ts';
import { createGymRouter } from './gym.ts';
import { createStorefrontRouter } from './storefront.ts';
import { verticalModules } from './verticals.ts';

/**
 * Host routers. Service routes now live in `@chth/module-service` and are
 * attached onto an empty Hono router by `mountModuleRoutes`.
 */
export function createVerticalMounts(): MountedModule[] {
  const [cafe, gym, service, store] = verticalModules;
  return [
    { module: cafe, router: createCafeMenuRouter() },
    { module: gym, router: createGymRouter() },
    { module: service, router: new Hono<TenantEnv>() },
    { module: store, router: createStorefrontRouter() },
  ];
}

export function mountVerticalModules(app: { route(path: string, router: unknown): unknown }): string[] {
  return mountModuleRoutes(app, createVerticalMounts());
}
