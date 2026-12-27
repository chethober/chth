import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { ChthHeroProvider } from './heroui.tsx';
import {
  DEFAULT_LOCALE,
  dirOf,
  formatNumber,
  isLocale,
  localeCookie,
  localeFromCookie,
  pickLocale,
  type Locale,
} from './kit/locales.js';

export type { Locale };
export { formatNumber };

export type TranslationRow = [fa: string, ar: string, ru: string, es: string];
export type TranslationTable = Record<string, TranslationRow>;

const COL: Record<Exclude<Locale, 'en'>, number> = { fa: 0, ar: 1, ru: 2, es: 3 };

interface LocaleContextValue {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  setLocale: (next: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  dir: 'ltr',
  setLocale: () => {},
});

function resolveInitialLocale(defaultLocale?: Locale): Locale {
  const fallback = defaultLocale ?? DEFAULT_LOCALE;
  if (typeof window === 'undefined') return fallback;
  const param = new URLSearchParams(window.location.search).get('lang');
  if (isLocale(param)) return param;
  const cookie = localeFromCookie(document.cookie);
  if (cookie) return cookie;
  if (defaultLocale) return defaultLocale;
  const browser = Array.isArray(navigator.languages) ? navigator.languages : [navigator.language];
  return pickLocale([...browser], fallback);
}

function applyLocaleToDocument(locale: Locale) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;
  document.documentElement.dir = dirOf(locale);
  document.cookie = localeCookie(locale);
}

export function LocaleProvider({ children, defaultLocale }: { children: ReactNode; defaultLocale?: Locale }) {
  const [locale, setState] = useState<Locale>(() => resolveInitialLocale(defaultLocale));

  useLayoutEffect(() => {
    applyLocaleToDocument(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    if (!isLocale(next)) return;
    applyLocaleToDocument(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === (defaultLocale ?? DEFAULT_LOCALE) && !url.searchParams.has('lang')) {
        // leave URL clean
      } else {
        url.searchParams.set('lang', next);
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    }
    setState(next);
  }, [defaultLocale]);

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, dir: dirOf(locale), setLocale }),
    [locale, setLocale],
  );

  return (
    <LocaleContext.Provider value={value}>
      <ChthHeroProvider locale={locale}>{children}</ChthHeroProvider>
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}

export function makeTranslator(table: TranslationTable) {
  return function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
    const row = table[key];
    const text = locale === 'en' || !row ? key : (row[COL[locale]] ?? key);
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  };
}

export function useTranslator(table: TranslationTable) {
  const { locale } = useLocale();
  return useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const row = table[key];
      const text = locale === 'en' || !row ? key : (row[COL[locale]] ?? key);
      return vars ? text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? '')) : text;
    },
    [locale, table],
  );
}
