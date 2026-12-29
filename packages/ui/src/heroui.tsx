import React, { createContext, useContext, type ReactNode } from 'react';
import {
  Button as HeroButton,
  I18nProvider,
  ToastProvider as HeroToastProvider,
  isRTL,
  toast as heroToast,
} from '@heroui/react';
import type { Locale } from './kit/locales.js';

export { HeroButton, I18nProvider, isRTL };
export {
  Alert as HeroUiAlert,
  Avatar as HeroUiAvatar,
  Badge as HeroUiBadge,
  Button as HeroUiButton,
  Card as HeroUiCard,
  Checkbox as HeroUiCheckbox,
  Chip as HeroUiChip,
  Description as HeroUiDescription,
  Drawer as HeroDrawer,
  EmptyState as HeroUiEmptyState,
  FieldError as HeroUiFieldError,
  Input as HeroUiInput,
  Label as HeroUiLabel,
  Modal as HeroModal,
  ProgressBar as HeroUiProgressBar,
  Sheet as HeroSheet,
  Switch as HeroUiSwitch,
  Table as HeroUiTable,
  Tabs as HeroTabs,
  TextArea as HeroUiTextArea,
  TextField as HeroUiTextField,
  Toast as HeroUiToast,
  ToastProvider as HeroToastProvider,
  ToggleButton as HeroUiToggleButton,
  Tooltip as HeroTooltip,
} from '@heroui/react';
export { heroToast };

export interface ChthToastOptions {
  description?: ReactNode;
  timeout?: number;
  onClose?: () => void;
}

type ToastFn = {
  (message: ReactNode, options?: ChthToastOptions & { variant?: 'default' | 'accent' | 'success' | 'warning' | 'danger' }): string;
  success(message: ReactNode, options?: ChthToastOptions): string;
  danger(message: ReactNode, options?: ChthToastOptions): string;
  error(message: ReactNode, options?: ChthToastOptions): string;
  warning(message: ReactNode, options?: ChthToastOptions): string;
  info(message: ReactNode, options?: ChthToastOptions): string;
  close(id: string): void;
  clear(): void;
};

/** Unified toast API backed by HeroUI v3 Toast queue (RTL-aware, dark/light tokens, WAI-ARIA). */
export const toast: ToastFn = Object.assign(
  (message: ReactNode, options?: ChthToastOptions & { variant?: 'default' | 'accent' | 'success' | 'warning' | 'danger' }) =>
    heroToast(message, options),
  {
    success: (message: ReactNode, options?: ChthToastOptions) => heroToast.success(message, options),
    danger: (message: ReactNode, options?: ChthToastOptions) => heroToast.danger(message, options),
    error: (message: ReactNode, options?: ChthToastOptions) => heroToast.danger(message, options),
    warning: (message: ReactNode, options?: ChthToastOptions) => heroToast.warning(message, options),
    info: (message: ReactNode, options?: ChthToastOptions) => heroToast.info(message, options),
    close: (id: string) => heroToast.close(id),
    clear: () => heroToast.clear(),
  },
);

const ToastMountedContext = createContext(false);

/** Mounts HeroUI v3 ToastProvider once with RTL-aware logical placement above the tab-bar. */
export function ChthToastProvider({
  placement = 'bottom end',
  children,
}: {
  placement?: 'bottom' | 'bottom start' | 'bottom end' | 'top' | 'top start' | 'top end';
  children?: ReactNode;
}) {
  const alreadyMounted = useContext(ToastMountedContext);
  if (alreadyMounted) return <>{children}</>;
  return (
    <ToastMountedContext.Provider value={true}>
      <HeroToastProvider placement={placement} maxVisibleToasts={3} className="chth-toast-region" />
      {children}
    </ToastMountedContext.Provider>
  );
}

export function ariaLocale(locale: string): string {
  const code = locale.toLowerCase().slice(0, 2);
  if (code === 'fa') return 'fa-IR';
  if (code === 'ar') return 'ar';
  if (code === 'ru') return 'ru-RU';
  if (code === 'es') return 'es-ES';
  return 'en-US';
}

/** React Aria locale + RTL + ToastProvider for HeroUI overlays, synced to CHTH `fa` / `en`. */
export function ChthHeroProvider({ locale, children }: { locale: Locale | string; children: ReactNode }) {
  return (
    <I18nProvider locale={ariaLocale(locale)}>
      <ChthToastProvider>{children}</ChthToastProvider>
    </I18nProvider>
  );
}
