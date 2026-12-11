import { assertModuleRegistry } from '@chth/module-sdk';
import { cafeModule } from '@chth/module-cafe';
import { gymModule } from '@chth/module-gym';
import { serviceModule } from '@chth/module-service';
import { storeModule } from '@chth/module-store';

/** Canonical verticals, in mount order. `service` keeps the `book` and `booking` aliases. */
export const verticalModules = [cafeModule, gymModule, serviceModule, storeModule] as const;

assertModuleRegistry(verticalModules);
