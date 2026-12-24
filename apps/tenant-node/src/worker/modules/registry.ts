import { Hono } from 'hono';
import { mountModuleRoutes, type MountedModule } from '@chth/module-sdk';
import type { TenantEnv } from '../env.ts';
import { verticalModules } from './verticals.ts';

/**
 * Host routers. All four vertical modules (cafe, gym, service, store) own
 * their routes inside their module packages and attach onto an empty Hono router.
 */
export function createVerticalMounts(): MountedModule[] {
  const [cafe, gym, service, store] = verticalModules;
  return [
    { module: cafe, router: new Hono<TenantEnv>() },
    { module: gym, router: new Hono<TenantEnv>() },
    { module: service, router: new Hono<TenantEnv>() },
    { module: store, router: new Hono<TenantEnv>() },
  ];
}

export function mountVerticalModules(app: { route(path: string, router: unknown): unknown }): string[] {
  return mountModuleRoutes(app, createVerticalMounts());
}
