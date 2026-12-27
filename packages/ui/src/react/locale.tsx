import React, { createContext, useContext, useEffect, useState } from 'react';
import copy from './copy.json';
import { isLocale, type Locale } from '../kit/locales.js';
import { useLocale as usePackLocale } from '../i18n.tsx';
import { ChthHeroProvider } from '../heroui.tsx';

type Vars = Record<string, string | number | null | undefined>;
type Translate = (key: string, vars?: Vars) => string;

const STRINGS = copy as Record<string, { fa: string; ar: string; ru: string; es: string }>;

function fill(text: string, vars?: Vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));
}

export function defaultTranslate(locale: string, key: string, vars?: Vars): string {
  const lang = locale.toLowerCase().slice(0, 2);
  const row = STRINGS[key];
  const text = lang === 'en' || !row ? key : (row[lang as 'fa' | 'ar' | 'ru' | 'es'] ?? key);
  return fill(text, vars);
}

interface Bridge {
  locale: string | null;
  translate: Translate | null;
  onLocaleChange: ((locale: string) => void) | null;
}

const BridgeContext = createContext<Bridge>({ locale: null, translate: null, onLocaleChange: null });

let active: Bridge = { locale: null, translate: null, onLocaleChange: null };

function currentLocale(): string {
  if (active.locale) return active.locale;
  if (typeof document !== 'undefined' && document.documentElement.lang) return document.documentElement.lang;
  return 'en';
}

/** Chrome strings. A mounted {@link UiLocaleProvider} can replace this with the app's own translator. */
export function tr(key: string, vars?: Vars): string {
  if (active.translate) return active.translate(key, vars);
  return defaultTranslate(currentLocale(), key, vars);
}

/** Reactive translator hook bound to the current UI locale (`fa` / `en` / `ar` / `ru` / `es`). */
export function useUiTranslator(): Translate {
  const bridge = useContext(BridgeContext);
  const locale = useUiLocale();
  return React.useCallback(
    (key: string, vars?: Vars) => {
      if (bridge.translate) return bridge.translate(key, vars);
      return defaultTranslate(locale, key, vars);
    },
    [bridge.translate, locale],
  );
}

export function useUiLocale(): Locale {
  const bridge = useContext(BridgeContext);
  const pack = usePackLocale();
  const raw = bridge.locale || pack.locale || 'en';
  return isLocale(raw) ? raw : 'en';
}

export function useSetLocale(): (locale: string) => void {
  const bridge = useContext(BridgeContext);
  const pack = usePackLocale();
  return (next: string) => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
      document.documentElement.dir = next === 'fa' || next === 'ar' ? 'rtl' : 'ltr';
    }
    if (bridge.onLocaleChange) bridge.onLocaleChange(next);
    else pack.setLocale(next as 'en' | 'fa' | 'ar' | 'ru' | 'es');
  };
}

/**
 * Lets a host (the café app) keep its own string table and locale store.
 * Without it, components follow `document.documentElement.lang` and the built-in fa/en/ar/ru/es table.
 */
export function UiLocaleProvider({
  locale,
  translate,
  onLocaleChange,
  children,
}: {
  locale: string;
  translate?: Translate;
  onLocaleChange?: (locale: string) => void;
  children: React.ReactNode;
}) {
  const value: Bridge = {
    locale,
    translate: translate ?? null,
    onLocaleChange: onLocaleChange ?? null,
  };
  active = value;
  useEffect(() => {
    active = value;
    return () => {
      active = { locale: null, translate: null, onLocaleChange: null };
    };
  });
  return (
    <BridgeContext.Provider value={value}>
      <ChthHeroProvider locale={locale}>{children}</ChthHeroProvider>
    </BridgeContext.Provider>
  );
}

/** Re-render when the document language changes and no provider is mounted. */
export function useDocumentLocale(): string {
  const bridge = useContext(BridgeContext);
  const [lang, setLang] = useState(currentLocale);
  useEffect(() => {
    if (bridge.locale) return;
    const el = document.documentElement;
    const obs = new MutationObserver(() => setLang(el.lang || 'en'));
    obs.observe(el, { attributes: true, attributeFilter: ['lang'] });
    return () => obs.disconnect();
  }, [bridge.locale]);
  return bridge.locale || lang;
}
