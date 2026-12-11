import { defineModule } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };

/**
 * Gym vertical. Live handlers still sit in
 * `apps/tenant-node/src/worker/modules/gym.ts` until #13 moves them into
 * `registerRoutes`. The standalone product in `apps/gym` stays deployed until
 * parity (ADR-003).
 */
export const gymModule = defineModule({
  id: 'gym',
  title: { fa: 'باشگاه', en: 'Gym' },
  description: {
    fa: 'کتابخانه حرکت، برنامه تمرین و ورود اعضا.',
    en: 'Exercise library, training programs, and member check-ins.',
  },
  routeAliases: [],
  migrations: [],
  permissions: [
    { id: 'gym.exercises.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن حرکت‌ها', en: 'View exercises' } },
    { id: 'gym.exercises.write', surfaces: ['admin'], description: { fa: 'افزودن حرکت', en: 'Add an exercise' } },
    { id: 'gym.programs.read', surfaces: ['public', 'desk', 'admin'], description: { fa: 'دیدن برنامه‌ها', en: 'View programs' } },
    { id: 'gym.programs.write', surfaces: ['desk', 'admin'], description: { fa: 'ساخت برنامه', en: 'Create a program' } },
    { id: 'gym.checkins.write', surfaces: ['desk', 'admin'], description: { fa: 'ثبت ورود', en: 'Check a member in' } },
  ],
  panels: {
    public: { id: 'gym.public.programs', title: { fa: 'برنامه‌ها', en: 'Programs' }, component: './web/public.tsx' },
    desk: { id: 'gym.desk.checkins', title: { fa: 'ورود', en: 'Check-in' }, component: './web/desk.tsx' },
    admin: { id: 'gym.admin.exercises', title: { fa: 'حرکت‌ها', en: 'Exercises' }, component: './web/admin.tsx' },
  },
  settings: [],
  i18n: { fa, en },
  offline: {
    cacheKeys: ['gym.exercises', 'gym.programs'],
    outboxHandlers: ['gym.checkins.write', 'gym.sessions.write'],
  },
  branding: { extends: [] },
});
