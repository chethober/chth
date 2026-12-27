import React, { type ReactNode } from 'react';
import { Button as HeroButton, I18nProvider, isRTL } from '@heroui/react';
import type { Locale } from './kit/locales.js';

export { HeroButton, I18nProvider, isRTL };
export {
  Button as HeroUiButton,
  Drawer as HeroDrawer,
  Modal as HeroModal,
  Sheet as HeroSheet,
  Tabs as HeroTabs,
} from '@heroui/react';

export function ariaLocale(locale: string): string {
  const code = locale.toLowerCase().slice(0, 2);
  if (code === 'fa') return 'fa-IR';
  if (code === 'ar') return 'ar';
  if (code === 'ru') return 'ru-RU';
  if (code === 'es') return 'es-ES';
  return 'en-US';
}

/** React Aria locale + RTL for HeroUI overlays, synced to CHTH `fa` / `en`. */
export function ChthHeroProvider({ locale, children }: { locale: Locale | string; children: ReactNode }) {
  return <I18nProvider locale={ariaLocale(locale)}>{children}</I18nProvider>;
}
