import React from 'react';
import { X } from 'lucide-react';
import { Dialog } from '../react/Dialog.tsx';
import { Button } from '../react/primitives.tsx';
import { formatDigits } from '../jalali.ts';
import type { GymLocale, GymToastItem } from './types.ts';
import { useGymLocale } from './useGymLocale.ts';

export interface GymCardSkeletonsProps {
  count?: number;
  height?: string;
  locale?: GymLocale;
}

/** Accessible skeleton blocks: only the first announces loading to screen readers. */
export function GymCardSkeletons({ count = 2, height = '5.5rem', locale }: GymCardSkeletonsProps) {
  const lang = useGymLocale(locale);
  const safeCount = Math.max(1, count);
  return (
    <div className="gym-skeleton-stack">
      {Array.from({ length: safeCount }).map((_, idx) => (
        <div
          key={idx}
          className="gym-skeleton-block"
          style={{ blockSize: height }}
          role={idx === 0 ? 'status' : undefined}
          aria-hidden={idx > 0 ? true : undefined}
        >
          {idx === 0 && (
            <span className="gym-sr-only">
              {lang === 'fa' ? 'در حال بارگذاری...' : 'Loading...'}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export interface GymDialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  footer?: React.ReactNode;
  busy?: boolean;
  children?: React.ReactNode;
}

export function GymDialog(props: GymDialogProps) {
  return <Dialog {...props} />;
}

export interface GymConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  promptValue?: string;
  onPromptChange?: (value: string) => void;
  promptPlaceholder?: string;
  onConfirm: () => void;
  onCancel: () => void;
  locale?: GymLocale;
}

export function GymConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  promptValue,
  onPromptChange,
  promptPlaceholder,
  onConfirm,
  onCancel,
  locale,
}: GymConfirmDialogProps) {
  const lang = useGymLocale(locale);
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel ?? (lang === 'fa' ? 'انصراف' : 'Cancel')}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel ?? (lang === 'fa' ? 'تایید' : 'Confirm')}
          </Button>
        </>
      }
    >
      <div className="gym-scope" style={{ display: 'grid', gap: 12 }}>
        <p className="gym-card-sub">{message}</p>
        {onPromptChange && (
          <input
            type="text"
            className="chth-input"
            value={promptValue ?? ''}
            placeholder={promptPlaceholder}
            onChange={(e) => onPromptChange(e.target.value)}
            autoFocus
          />
        )}
      </div>
    </Dialog>
  );
}

export interface GymToastStackProps {
  toasts: GymToastItem[];
  onDismiss: (id: string) => void;
  locale?: GymLocale;
}

export function GymToastStack({ toasts, onDismiss, locale }: GymToastStackProps) {
  const lang = useGymLocale(locale);
  if (toasts.length === 0) return null;
  return (
    <div className="gym-toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className={`gym-toast gym-toast--${toast.tone ?? 'info'}`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            className="gym-icon-btn"
            onClick={() => onDismiss(toast.id)}
            aria-label={lang === 'fa' ? 'بستن' : 'Dismiss'}
          >
            <X width={14} height={14} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

export interface GymRestTimerProps {
  remainingSeconds: number;
  totalSeconds: number;
  onAddSeconds: (delta: number) => void;
  onStop: () => void;
  locale?: GymLocale;
}

export function GymRestTimer({
  remainingSeconds,
  totalSeconds,
  onAddSeconds,
  onStop,
  locale,
}: GymRestTimerProps) {
  const lang = useGymLocale(locale);
  const safeTotal = Math.max(1, totalSeconds);
  const pct = Math.max(0, Math.min(100, (remainingSeconds / safeTotal) * 100));

  return (
    <div
      className="gym-rest-timer"
      role="timer"
      aria-label={lang === 'fa' ? 'زمان استراحت ست' : 'Rest timer'}
    >
      <span className="gym-rest-ring">
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <path
            className="gym-rest-ring-track"
            strokeWidth="3.5"
            stroke="currentColor"
            fill="none"
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          />
          <path
            className="gym-rest-ring-fill"
            strokeDasharray={`${pct.toFixed(1)}, 100`}
            strokeWidth="3.5"
            strokeLinecap="round"
            stroke="currentColor"
            fill="none"
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          />
        </svg>
        <span className="gym-rest-ring-value">
          {formatDigits(String(Math.max(0, Math.ceil(remainingSeconds))), lang)}
        </span>
      </span>
      <span style={{ fontSize: 13, fontWeight: 700 }}>
        {lang === 'fa' ? 'استراحت' : 'Rest'}
      </span>
      <button type="button" className="gym-btn gym-btn--sm" onClick={() => onAddSeconds(15)}>
        {lang === 'fa' ? '+۱۵ ث' : '+15s'}
      </button>
      <button type="button" className="gym-btn gym-btn--sm" onClick={() => onAddSeconds(30)}>
        {lang === 'fa' ? '+۳۰ ث' : '+30s'}
      </button>
      <button
        type="button"
        className="gym-icon-btn"
        onClick={onStop}
        aria-label={lang === 'fa' ? 'پایان استراحت' : 'Stop rest timer'}
      >
        <X width={15} height={15} aria-hidden="true" />
      </button>
    </div>
  );
}
