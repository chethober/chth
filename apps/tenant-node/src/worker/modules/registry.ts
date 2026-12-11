import { mountModuleRoutes, type MountedModule } from '@chth/module-sdk';
import { createBookingRouter } from './booking.ts';
import { createCafeMenuRouter } from './cafe-menu.ts';
import { createGymRouter } from './gym.ts';
import { createStorefrontRouter } from './storefront.ts';
import { verticalModules } from './verticals.ts';

/**
 * Host routers. Feature code stays in this folder until the owning issue
 * (#10 store, #11 service, #12 cafe, #13 gym) moves handlers into the module
 * package's `registerRoutes`. Prefixes come from the module manifests.
 */
export function createVerticalMounts(): MountedModule[] {
  const [cafe, gym, service, store] = verticalModules;
  return [
    { module: cafe, router: createCafeMenuRouter() },
    { module: gym, router: createGymRouter() },
    { module: service, router: createBookingRouter() },
    { module: store, router: createStorefrontRouter() },
  ];
}

export function mountVerticalModules(app: { route(path: string, router: unknown): unknown }): string[] {
  return mountModuleRoutes(app, createVerticalMounts());
}
