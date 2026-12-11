import { moduleApiPath, moduleRoutePrefixes, type ChthModule, type ModuleRouter } from './contract.ts';

export interface MountedModule {
  module: Pick<ChthModule, 'id' | 'routeAliases' | 'registerRoutes'>;
  /** Host-owned router (a Hono instance). Existing handlers stay here until the module package takes them over. */
  router: unknown;
}

/**
 * Mount each vertical at `/api/modules/<id>` and at every legacy alias.
 * Calls `registerRoutes` on the same router first, so new handlers share it.
 * Does not filter by the tenant's enabled list: every registered vertical is
 * mounted, which is what tenant-node does today.
 */
export function mountModuleRoutes(
  app: { route(path: string, router: unknown): unknown },
  entries: readonly MountedModule[],
): string[] {
  const mounted: string[] = [];
  for (const entry of entries) {
    entry.module.registerRoutes?.(entry.router as ModuleRouter);
    for (const prefix of moduleRoutePrefixes(entry.module)) {
      const path = moduleApiPath(prefix);
      app.route(path, entry.router);
      mounted.push(path);
    }
  }
  return mounted;
}
