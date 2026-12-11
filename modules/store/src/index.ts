import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };

/**
 * Store vertical. Live handlers still sit in
 * `apps/tenant-node/src/worker/modules/storefront.ts` until #10 moves them
 * into `registerRoutes`. Customer checkout (Stripe, Zarinpal) stays; that is
 * the business charging its customer.
 */
export const storeModule = defineModule({
  id: 'store',
  title: { fa: 'فروشگاه', en: 'Store' },
  description: {
    fa: 'گالری کالا، منطقه ارسال، تسویه و صف آماده‌سازی.',
    en: 'Product gallery, shipping zones, checkout, and the pick-pack queue.',
  },
  routeAliases: ['storefront'],
  migrations: [],
  permissions: [
    { id: 'store.shipping.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن مناطق ارسال', en: 'View shipping zones' } },
    { id: 'store.shipping.write', surfaces: ['admin'], description: { fa: 'ویرایش ارسال', en: 'Edit shipping zones' } },
    { id: 'store.checkout', surfaces: ['public'], description: { fa: 'تسویه خریدار', en: 'Customer checkout' } },
    { id: 'store.shipments.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن مرسوله‌ها', en: 'View shipments' } },
    { id: 'store.shipments.write', surfaces: ['desk', 'admin'], description: { fa: 'به‌روزرسانی مرسوله', en: 'Update a shipment' } },
  ],
  panels: {
    public: { id: 'store.public.catalog', title: { fa: 'کالاها', en: 'Products' }, component: './web/public.tsx' },
    desk: { id: 'store.desk.pack', title: { fa: 'آماده‌سازی', en: 'Pick and pack' }, component: './web/desk.tsx' },
    admin: { id: 'store.admin.shipping', title: { fa: 'ارسال', en: 'Shipping' }, component: './web/admin.tsx' },
  },
  settings: [],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['store.shipping', 'store.shipments'],
    outboxHandlers: ['store.shipments.update'],
  },
  branding: { extends: [] },
});
