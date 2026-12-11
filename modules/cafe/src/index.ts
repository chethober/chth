import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };

/**
 * Cafe vertical. Live handlers still sit in
 * `apps/tenant-node/src/worker/modules/cafe-menu.ts` until #12 moves them
 * into `registerRoutes`. Add new tables as migrations here and keep the SQL
 * idempotent. See docs/guides/add-a-module.md.
 */
export const cafeModule = defineModule({
  id: 'cafe',
  title: { fa: 'کافه', en: 'Cafe' },
  description: {
    fa: 'منوی میز، تیکت آشپزخانه و چیدمان میزها.',
    en: 'Table menu, kitchen tickets, and the dining-table map.',
  },
  routeAliases: ['cafe-menu'],
  migrations: [],
  permissions: [
    { id: 'cafe.tables.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن میزها', en: 'View tables' } },
    { id: 'cafe.tables.write', surfaces: ['admin'], description: { fa: 'ساخت و ویرایش میز', en: 'Create and edit tables' } },
    { id: 'cafe.kds.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن صف آشپزخانه', en: 'View the kitchen queue' } },
    { id: 'cafe.kds.write', surfaces: ['desk', 'admin'], description: { fa: 'تغییر وضعیت تیکت', en: 'Update a kitchen ticket' } },
  ],
  panels: {
    public: { id: 'cafe.public.menu', title: { fa: 'منو', en: 'Menu' }, component: './web/public.tsx' },
    desk: { id: 'cafe.desk.kds', title: { fa: 'آشپزخانه', en: 'Kitchen' }, component: './web/desk.tsx' },
    admin: { id: 'cafe.admin.tables', title: { fa: 'میزها', en: 'Tables' }, component: './web/admin.tsx' },
  },
  settings: [],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['cafe.tables', 'cafe.kds'],
    outboxHandlers: ['cafe.kds.status'],
  },
  branding: { extends: [] },
});
