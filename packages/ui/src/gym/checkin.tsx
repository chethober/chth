import React, { useEffect, useState } from 'react';
import { Dumbbell, Play } from 'lucide-react';
import { Dialog } from '../react/Dialog.tsx';
import { Button } from '../react/primitives.tsx';
import { formatDigits } from '../jalali.ts';
import type { GymLocale } from './types.ts';
import { useGymLocale } from './useGymLocale.ts';

export interface GymCheckinModalProps {
  open: boolean;
  onClose: () => void;
  workoutTitle?: string;
  summaryText?: string;
  initialWeightKg?: number;
  lastWeightKg?: number | null;
  onSaveWeight?: (weightKg: number) => void | Promise<void>;
  onSkip?: () => void;
  onStartWorkout: (weightKg: number | null) => void;
  locale?: GymLocale;
}

/** Two-step pre-workout weigh-in modal ported from apps/gym/src/frontend/checkinUi.ts. */
export function GymCheckinModal({
  open,
  onClose,
  workoutTitle,
  summaryText,
  initialWeightKg = 75,
  lastWeightKg,
  onSaveWeight,
  onSkip,
  onStartWorkout,
  locale,
}: GymCheckinModalProps) {
  const lang = useGymLocale(locale);
  const [step, setStep] = useState<1 | 2>(1);
  const [weight, setWeight] = useState(initialWeightKg);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setWeight(initialWeightKg);
    }
  }, [open, initialWeightKg]);

  const adjust = (delta: number) => {
    setWeight((prev) => Math.max(30, Math.min(250, Math.round((prev + delta) * 10) / 10)));
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (onSaveWeight) await onSaveWeight(weight);
      setStep(2);
    } finally {
      setSaving(false);
    }
  };

  const stepLabel =
    lang === 'fa'
      ? `مرحله ${formatDigits(String(step), 'fa')} از ۲`
      : `Step ${step} of 2`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={stepLabel}
      size="sm"
      busy={saving}
      footer={
        step === 1 ? (
          <>
            <Button
              variant="ghost"
              onClick={() => {
                onSkip?.();
                setStep(2);
              }}
            >
              {lang === 'fa' ? 'رد کردن' : 'Skip'}
            </Button>
            <Button variant="primary" loading={saving} onClick={(e) => void handleContinue(e)}>
              {lang === 'fa' ? 'ثبت و ادامه' : 'Save & continue'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => setStep(1)}>
              {lang === 'fa' ? 'بازگشت' : 'Back'}
            </Button>
            <Button variant="primary" onClick={() => onStartWorkout(weight)}>
              <Play width={14} height={14} aria-hidden="true" />
              <span>{lang === 'fa' ? 'شروع تمرین' : 'Start workout'}</span>
            </Button>
          </>
        )
      }
    >
      <div className="gym-scope" style={{ display: 'grid', gap: 18 }}>
        <div className="gym-ci-steps" aria-hidden="true">
          <span className={step >= 1 ? 'is-on' : ''} />
          <span className={step >= 2 ? 'is-on' : ''} />
        </div>

        {step === 1 ? (
          <form onSubmit={(e) => void handleContinue(e)} style={{ display: 'grid', gap: 16 }}>
            <div style={{ textAlign: 'center' }}>
              <h3 className="gym-card-title">{lang === 'fa' ? 'وزن امروز' : "Today's weight"}</h3>
              <p className="gym-card-sub">
                {lang === 'fa'
                  ? 'قبل از شروع تمرین، وزن امروزت را ثبت کن.'
                  : 'Log your weight before starting your workout.'}
              </p>
            </div>
            <div className="gym-ci-weight">
              <button
                type="button"
                className="gym-btn"
                aria-label={lang === 'fa' ? 'کاهش وزن' : 'Decrease weight'}
                onClick={() => adjust(-0.1)}
              >
                −
              </button>
              <label style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
                <input
                  type="number"
                  step="0.1"
                  min="30"
                  max="250"
                  inputMode="decimal"
                  className="gym-ci-weight-input"
                  value={weight}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) setWeight(n);
                  }}
                  aria-label={lang === 'fa' ? 'وزن امروز به کیلوگرم' : "Today's weight in kg"}
                />
                <span style={{ fontSize: 13, color: 'var(--gym-muted)' }}>kg</span>
              </label>
              <button
                type="button"
                className="gym-btn"
                aria-label={lang === 'fa' ? 'افزایش وزن' : 'Increase weight'}
                onClick={() => adjust(0.1)}
              >
                +
              </button>
            </div>
            {lastWeightKg != null && (
              <p className="gym-card-sub" style={{ textAlign: 'center' }}>
                {lang === 'fa'
                  ? `آخرین وزن ثبت‌شده: ${formatDigits(String(lastWeightKg), 'fa')} کیلو`
                  : `Last recorded weight: ${lastWeightKg} kg`}
              </p>
            )}
          </form>
        ) : (
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center', textAlign: 'center' }}>
            <span className="gym-brand-mark" style={{ inlineSize: 48, blockSize: 48, borderRadius: 14 }}>
              <Dumbbell width={22} height={22} aria-hidden="true" />
            </span>
            <h3 className="gym-card-title">{lang === 'fa' ? 'آماده‌ای؟' : 'Ready to train?'}</h3>
            {workoutTitle && <p className="gym-card-sub">{workoutTitle}</p>}
            {summaryText && <span className="gym-chip gym-chip--accent">{summaryText}</span>}
          </div>
        )}
      </div>
    </Dialog>
  );
}
