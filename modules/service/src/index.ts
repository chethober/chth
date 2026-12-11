import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };

/**
 * Service vertical: online booking for services, salons, and rooms.
 * Canonical id is `service`. Legacy ids `book` and `booking` stay as route
 * aliases and as stored values in `enabled_modules_json` until a later issue
 * rewrites them. Live handlers still sit in
 * `apps/tenant-node/src/worker/modules/booking.ts` until #11 moves them.
 */
export const serviceModule = defineModule({
  id: 'service',
  title: { fa: 'نوبت‌دهی', en: 'Service booking' },
  description: {
    fa: 'رزرو آنلاین خدمات، سالن و اتاق، با تقویم نوبت و برنامه کارکنان.',
    en: 'Online booking for services, salons, and rooms, with a slot calendar and a staff schedule.',
  },
  routeAliases: ['book', 'booking'],
  migrations: [],
  permissions: [
    { id: 'service.schedule.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن برنامه هفتگی', en: 'View the weekly schedule' } },
    { id: 'service.schedule.write', surfaces: ['admin'], description: { fa: 'ویرایش برنامه', en: 'Edit the schedule' } },
    { id: 'service.availability.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن زمان آزاد', en: 'View open slots' } },
    { id: 'service.appointments.read', surfaces: ['desk', 'admin'], description: { fa: 'دیدن نوبت‌ها', en: 'View appointments' } },
    { id: 'service.appointments.write', surfaces: ['public', 'desk', 'admin'], description: { fa: 'ثبت نوبت', en: 'Book an appointment' } },
  ],
  panels: {
    public: { id: 'service.public.calendar', title: { fa: 'تقویم', en: 'Calendar' }, component: './web/public.tsx' },
    desk: { id: 'service.desk.timeline', title: { fa: 'خط زمان', en: 'Timeline' }, component: './web/desk.tsx' },
    admin: { id: 'service.admin.schedule', title: { fa: 'برنامه', en: 'Schedule' }, component: './web/admin.tsx' },
  },
  settings: [],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['service.schedule', 'service.appointments'],
    outboxHandlers: ['service.appointments.create'],
  },
  branding: { extends: [] },
});
