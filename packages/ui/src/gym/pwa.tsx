import React, { useState } from 'react';
import { Bell, Download, RefreshCw, Smartphone, WifiOff, X } from 'lucide-react';
import { formatDigits, formatDisplayDate, formatTime24h } from '../jalali.ts';
import { Field, Switch } from '../react/primitives.tsx';
import { ChthSelect, ChthTimePicker } from '../react/hero-forms.tsx';
import type { GymLocale, GymSyncState } from './types.ts';
import { useGymLocale } from './useGymLocale.ts';

export interface GymInstallBannerProps {
  appName: string;
  description?: string;
  iconUrl?: string;
  onInstall: () => void;
  onDismiss: () => void;
  /** Renders inside document flow (useful for catalog previews) instead of fixed. */
  inline?: boolean;
  locale?: GymLocale;
}

/** Safe-area dismissible install banner that clears bottom nav & primary CTAs even at 320×568. */
export function GymInstallBanner({
  appName,
  description,
  iconUrl,
  onInstall,
  onDismiss,
  inline = false,
  locale,
}: GymInstallBannerProps) {
  const lang = useGymLocale(locale);
  return (
    <aside
      className={`gym-install-banner${inline ? ' gym-install-banner--inline' : ''}`}
      role="region"
      aria-label={lang === 'fa' ? `نصب ${appName}` : `Install ${appName}`}
    >
      {iconUrl ? (
        <img src={iconUrl} alt="" width={32} height={32} style={{ borderRadius: 8, flexShrink: 0 }} />
      ) : (
        <span className="gym-brand-mark" style={{ inlineSize: 32, blockSize: 32 }}>
          <Smartphone width={16} height={16} aria-hidden="true" />
        </span>
      )}
      <div style={{ flex: 1, minInlineSize: 0, display: 'grid', gap: 2 }}>
        <strong style={{ fontSize: 13 }}>
          {lang === 'fa' ? `نصب ${appName}` : `Install ${appName}`}
        </strong>
        <span className="gym-card-sub" style={{ fontSize: 11 }}>
          {description ??
            (lang === 'fa'
              ? 'اجرای سریع از صفحه اصلی، حتی بدون اینترنت.'
              : 'Quick access from your home screen, even offline.')}
        </span>
      </div>
      <button type="button" className="gym-btn gym-btn--primary gym-btn--sm" onClick={onInstall}>
        {lang === 'fa' ? 'نصب' : 'Install'}
      </button>
      <button
        type="button"
        className="gym-icon-btn"
        aria-label={lang === 'fa' ? 'بستن' : 'Dismiss'}
        onClick={onDismiss}
      >
        <X width={14} height={14} aria-hidden="true" />
      </button>
    </aside>
  );
}

export interface GymInstallCardProps {
  appName: string;
  onInstall: () => void;
  locale?: GymLocale;
}

export function GymInstallCard({ appName, onInstall, locale }: GymInstallCardProps) {
  const lang = useGymLocale(locale);
  return (
    <section className="gym-card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minInlineSize: 0, flex: '1 1 220px' }}>
        <span className="gym-brand-mark" style={{ inlineSize: 40, blockSize: 40, borderRadius: 12 }}>
          <Smartphone width={18} height={18} aria-hidden="true" />
        </span>
        <div style={{ display: 'grid', gap: 2 }}>
          <strong style={{ fontSize: 14 }}>{lang === 'fa' ? 'نصب اپلیکیشن' : 'Install app'}</strong>
          <span className="gym-card-sub" style={{ fontSize: 12 }}>
            {lang === 'fa'
              ? `${appName} را مثل یک برنامه نصب کنید تا بدون اینترنت هم کار کند.`
              : `Install ${appName} for fast offline access on your phone or desktop.`}
          </span>
        </div>
      </div>
      <button type="button" className="gym-btn gym-btn--primary gym-btn--sm" onClick={onInstall}>
        <Download width={14} height={14} aria-hidden="true" />
        <span>{lang === 'fa' ? 'نصب اپلیکیشن' : 'Install app'}</span>
      </button>
    </section>
  );
}

export interface GymSyncIndicatorProps {
  state: GymSyncState;
  pendingCount?: number;
  locale?: GymLocale;
}

export function GymSyncIndicator({ state, pendingCount = 0, locale }: GymSyncIndicatorProps) {
  const lang = useGymLocale(locale);
  const labels: Record<GymSyncState, { fa: string; en: string }> = {
    online: { fa: 'متصل', en: 'Online' },
    offline: { fa: 'آفلاین', en: 'Offline' },
    syncing: { fa: 'در حال همگام‌سازی', en: 'Syncing' },
    error: { fa: 'خطای همگام‌سازی', en: 'Sync error' },
  };
  const suffix =
    pendingCount > 0
      ? lang === 'fa'
        ? ` · ${formatDigits(String(pendingCount), 'fa')} در صف`
        : ` · ${pendingCount} pending`
      : '';
  return (
    <span className="gym-sync-pill" role="status" aria-live="polite" data-state={state}>
      <span className="gym-sync-dot" aria-hidden="true" />
      <span>
        {labels[state][lang]}
        {suffix}
      </span>
    </span>
  );
}

export interface GymOfflineBannerProps {
  lastSyncedAt?: string | null;
  pendingCount?: number;
  onRetry?: () => void;
  locale?: GymLocale;
}

export function GymOfflineBanner({
  lastSyncedAt,
  pendingCount = 0,
  onRetry,
  locale,
}: GymOfflineBannerProps) {
  const lang = useGymLocale(locale);
  const syncedText = lastSyncedAt
    ? `${formatDisplayDate(lastSyncedAt, lang)} · ${formatTime24h(lastSyncedAt, 'Asia/Tehran', lang)}`
    : null;

  return (
    <div className="gym-offline-banner" role="status" aria-live="polite">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <WifiOff width={16} height={16} aria-hidden="true" />
        <span>
          {lang === 'fa'
            ? 'اتصال قطع است؛ تغییرات روی دستگاه ذخیره می‌شود.'
            : 'Offline — changes stay queued on this device.'}
        </span>
        {pendingCount > 0 && (
          <span className="gym-chip">
            {lang === 'fa'
              ? `${formatDigits(String(pendingCount), 'fa')} تغییر در صف`
              : `${pendingCount} queued`}
          </span>
        )}
        {syncedText && (
          <span style={{ fontSize: 12, opacity: 0.9 }}>
            {lang === 'fa' ? `آخرین همگام‌سازی: ${syncedText}` : `Last synced: ${syncedText}`}
          </span>
        )}
      </div>
      {onRetry && (
        <button type="button" className="gym-btn gym-btn--sm" onClick={onRetry}>
          <RefreshCw width={13} height={13} aria-hidden="true" />
          <span>{lang === 'fa' ? 'تلاش دوباره' : 'Retry'}</span>
        </button>
      )}
    </div>
  );
}

export interface GymNotifyCardProps {
  enabled: boolean;
  linked?: boolean;
  time24h?: string;
  onToggle: (next: boolean) => void;
  onTimeChange?: (time: string) => void;
  onLink?: () => void;
  locale?: GymLocale;
}

export function GymNotifyCard({
  enabled,
  linked = true,
  time24h = '20:00',
  onToggle,
  onTimeChange,
  onLink,
  locale,
}: GymNotifyCardProps) {
  const lang = useGymLocale(locale);
  return (
    <section className="gym-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Bell width={18} height={18} aria-hidden="true" style={{ color: 'var(--gym-highlight)' }} />
        <div>
          <h3 className="gym-card-title">{lang === 'fa' ? 'یادآور تمرین' : 'Workout reminders'}</h3>
          <p className="gym-card-sub">
            {lang === 'fa'
              ? 'ارسال اختیاری یادآور روزانه در تلگرام.'
              : 'Optional daily workout reminder via Telegram.'}
          </p>
        </div>
      </div>

      {linked ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600 }}>
            <span>{lang === 'fa' ? 'فعال‌سازی یادآور روزانه' : 'Enable daily reminder'}</span>
            <Switch
              checked={enabled}
              onChange={onToggle}
              label={lang === 'fa' ? 'فعال‌سازی یادآور روزانه' : 'Enable daily reminder'}
            />
          </div>
          {enabled && onTimeChange && (
            <Field label={lang === 'fa' ? 'ساعت یادآور (۲۴ ساعته)' : 'Reminder time (24h)'}>
              <ChthTimePicker
                value={time24h}
                onChange={onTimeChange}
                locale={lang}
              />
            </Field>
          )}
        </div>
      ) : (
        onLink && (
          <div>
            <button type="button" className="gym-btn gym-btn--primary gym-btn--sm" onClick={onLink}>
              {lang === 'fa' ? 'اتصال تلگرام' : 'Link Telegram'}
            </button>
          </div>
        )
      )}
    </section>
  );
}

export interface GymActivationCardProps {
  mode: 'first' | 'return' | 'recap';
  lastWorkoutTitle?: string;
  recapText?: string;
  shareSlot?: React.ReactNode;
  onStartGuided?: (input: { level: 'beginner' | 'intermediate' | 'advanced'; daysPerWeek: number }) => void;
  onRepeatLast?: () => void;
  onOpenPlan?: () => void;
  onDismiss?: () => void;
  locale?: GymLocale;
}

export function GymActivationCard({
  mode,
  lastWorkoutTitle,
  recapText,
  shareSlot,
  onStartGuided,
  onRepeatLast,
  onOpenPlan,
  onDismiss,
  locale,
}: GymActivationCardProps) {
  const lang = useGymLocale(locale);
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [days, setDays] = useState(3);

  if (mode === 'return') {
    return (
      <section className="gym-card">
        <h3 className="gym-card-title">{lang === 'fa' ? 'تمرین بعدی، آماده است' : 'Your next workout is ready'}</h3>
        {lastWorkoutTitle && <p className="gym-card-sub">{lastWorkoutTitle}</p>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {onRepeatLast && (
            <button type="button" className="gym-btn gym-btn--primary" onClick={onRepeatLast}>
              {lang === 'fa' ? 'تکرار آخرین تمرین' : 'Repeat last workout'}
            </button>
          )}
          {onOpenPlan && (
            <button type="button" className="gym-btn" onClick={onOpenPlan}>
              {lang === 'fa' ? 'تنظیم روزهای تمرین' : 'Edit weekly plan'}
            </button>
          )}
        </div>
      </section>
    );
  }

  if (mode === 'recap') {
    return (
      <section className="gym-card" role="status">
        <h3 className="gym-card-title">{lang === 'fa' ? 'تمرینت ثبت شد!' : 'Workout saved!'}</h3>
        {recapText && <p className="gym-card-sub">{recapText}</p>}
        {shareSlot}
        {onOpenPlan && (
          <div>
            <button type="button" className="gym-btn" onClick={onOpenPlan}>
              {lang === 'fa' ? 'برنامه‌ریزی جلسه بعد' : 'Plan next session'}
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="gym-card">
      <h3 className="gym-card-title">{lang === 'fa' ? 'اولین تمرینت را آماده کن' : 'Set up your first workout'}</h3>
      <p className="gym-card-sub">
        {lang === 'fa'
          ? 'سطح و تعداد جلساتت را انتخاب کن؛ بدون نیاز به ساخت حساب شروع کن.'
          : 'Pick your level and weekly sessions to get a ready-made plan.'}
      </p>
      <div className="gym-range-row">
        <Field label={lang === 'fa' ? 'تجربه تمرین' : 'Experience'}>
          <ChthSelect
            value={level}
            onChange={(v) => setLevel(v as typeof level)}
            options={[
              { value: 'beginner', label: lang === 'fa' ? 'تازه شروع کرده‌ام' : 'Beginner' },
              { value: 'intermediate', label: lang === 'fa' ? 'به‌طور منظم تمرین می‌کنم' : 'Intermediate' },
              { value: 'advanced', label: lang === 'fa' ? 'باتجربه هستم' : 'Advanced' },
            ]}
          />
        </Field>
        <Field label={lang === 'fa' ? 'جلسات در هفته' : 'Sessions per week'}>
          <ChthSelect
            value={String(days)}
            onChange={(v) => setDays(Number(v))}
            options={[
              { value: '2', label: lang === 'fa' ? '۲ جلسه' : '2 sessions' },
              { value: '3', label: lang === 'fa' ? '۳ جلسه' : '3 sessions' },
              { value: '4', label: lang === 'fa' ? '۴ جلسه' : '4 sessions' },
            ]}
          />
        </Field>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {onStartGuided && (
          <button
            type="button"
            className="gym-btn gym-btn--primary"
            onClick={() => onStartGuided({ level, daysPerWeek: days })}
          >
            {lang === 'fa' ? 'مشاهده برنامه پیشنهادی' : 'View suggested plan'}
          </button>
        )}
        {onDismiss && (
          <button type="button" className="gym-btn gym-btn--ghost" onClick={onDismiss}>
            {lang === 'fa' ? 'خودم برنامه دارم' : 'I have my own plan'}
          </button>
        )}
      </div>
    </section>
  );
}
