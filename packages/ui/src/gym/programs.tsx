import React, { useMemo, useState } from 'react';
import { Info, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { formatDigits } from '../jalali.ts';
import { Button, Field } from '../react/primitives.tsx';
import { ChthSelect } from '../react/hero-forms.tsx';
import type { GymLocale, GymProgramSummary } from './types.ts';
import { useGymLocale } from './useGymLocale.ts';

export interface GymProgramCardProps {
  program: GymProgramSummary;
  index?: number;
  onOpen?: (program: GymProgramSummary) => void;
  locale?: GymLocale;
}

export function GymProgramCard({ program, index = 0, onOpen, locale }: GymProgramCardProps) {
  const lang = useGymLocale(locale);
  const idxText = `${String(index + 1).padStart(2, '0')} / PROGRAM`;
  const href = program.href || `/programs/${program.id}`;

  return (
    <article className="gym-card">
      <span className="gym-program-index" dir="ltr">{idxText}</span>
      <h3 className="gym-card-title">{program.title}</h3>
      <p className="gym-card-sub">{program.description}</p>
      <div className="gym-meta-row">
        <span className="gym-chip gym-chip--accent">{program.levelLabel}</span>
        <span className="gym-chip">
          {lang === 'fa'
            ? `${formatDigits(String(program.exerciseCount), 'fa')} حرکت`
            : `${program.exerciseCount} exercises`}
        </span>
        <span className="gym-chip">
          {lang === 'fa'
            ? `${formatDigits(String(program.durationMinutes), 'fa')} دقیقه`
            : `${program.durationMinutes} min`}
        </span>
      </div>
      <div>
        <a
          href={href}
          className="gym-btn"
          onClick={onOpen ? (e) => { e.preventDefault(); onOpen(program); } : undefined}
        >
          {lang === 'fa' ? 'دیدن برنامه' : 'View program'}
        </a>
      </div>
    </article>
  );
}

export interface GymPublicProgramsGridProps {
  title?: string;
  description?: string;
  programs: GymProgramSummary[];
  onOpenProgram?: (program: GymProgramSummary) => void;
  locale?: GymLocale;
}

export function GymPublicProgramsGrid({
  title,
  description,
  programs,
  onOpenProgram,
  locale,
}: GymPublicProgramsGridProps) {
  const lang = useGymLocale(locale);
  return (
    <section className="gym-scope" style={{ display: 'grid', gap: 18 }}>
      {(title || description) && (
        <header style={{ display: 'grid', gap: 8 }}>
          {title && <h2 className="gym-card-title" style={{ fontSize: 24 }}>{title}</h2>}
          {description && <p className="gym-card-sub">{description}</p>}
        </header>
      )}
      <div className="gym-program-grid">
        {programs.map((program, idx) => (
          <GymProgramCard
            key={program.id}
            program={program}
            index={idx}
            onOpen={onOpenProgram}
            locale={lang}
          />
        ))}
      </div>
    </section>
  );
}

export interface GymProgramDetailProps {
  program: GymProgramSummary;
  onStart?: (program: GymProgramSummary) => void;
  onBack?: () => void;
  locale?: GymLocale;
}

export function GymProgramDetail({ program, onStart, onBack, locale }: GymProgramDetailProps) {
  const lang = useGymLocale(locale);
  const exercises = program.exercises ?? [];

  return (
    <section className="gym-scope" style={{ display: 'grid', gap: 20 }}>
      {onBack && (
        <div>
          <button type="button" className="gym-btn gym-btn--ghost gym-btn--sm" onClick={onBack}>
            {lang === 'fa' ? 'بازگشت به برنامه‌ها' : 'Back to programs'}
          </button>
        </div>
      )}

      <header className="gym-card">
        <span className="gym-program-index">{lang === 'fa' ? 'جزئیات برنامه' : 'PROGRAM DETAILS'}</span>
        <h2 className="gym-card-title" style={{ fontSize: 26 }}>{program.title}</h2>
        <p className="gym-card-sub">{program.description}</p>
        <div className="gym-meta-row">
          <span className="gym-chip gym-chip--accent">{program.levelLabel}</span>
          <span className="gym-chip">
            {lang === 'fa'
              ? `${formatDigits(String(exercises.length || program.exerciseCount), 'fa')} حرکت`
              : `${exercises.length || program.exerciseCount} exercises`}
          </span>
          <span className="gym-chip">
            {lang === 'fa'
              ? `حدود ${formatDigits(String(program.durationMinutes), 'fa')} دقیقه`
              : `About ${program.durationMinutes} min`}
          </span>
        </div>
        {onStart && (
          <div>
            <button type="button" className="gym-btn gym-btn--primary" onClick={() => onStart(program)}>
              {lang === 'fa' ? 'باز کردن برنامه و شروع تمرین' : 'Start this program'}
            </button>
          </div>
        )}
      </header>

      <ol className="gym-exercise-list">
        {exercises.map((ex, idx) => (
          <li key={ex.id} className="gym-exercise-card">
            <div style={{ display: 'grid', gap: 8 }}>
              <span className="gym-program-index" dir="ltr">{String(idx + 1).padStart(2, '0')}</span>
              <h3 className="gym-card-title">{ex.name}</h3>
              <div className="gym-meta-row">
                <span className="gym-chip">
                  {lang === 'fa'
                    ? `${formatDigits(String(ex.targetSets), 'fa')} ست × ${formatDigits(String(ex.targetReps), 'fa')} تکرار`
                    : `${ex.targetSets} sets × ${ex.targetReps} reps`}
                </span>
                <span className="gym-chip">
                  {lang === 'fa'
                    ? `${formatDigits(String(ex.restSeconds), 'fa')} ثانیه استراحت`
                    : `${ex.restSeconds}s rest`}
                </span>
              </div>
              {ex.notes && <p className="gym-card-sub">{ex.notes}</p>}
            </div>
            {ex.gifUrl ? <img src={ex.gifUrl} alt={ex.name} loading="lazy" width={112} height={112} /> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

export interface GymProgramNotFoundProps {
  onBrowse?: () => void;
  locale?: GymLocale;
}

export function GymProgramNotFound({ onBrowse, locale }: GymProgramNotFoundProps) {
  const lang = useGymLocale(locale);
  return (
    <section className="gym-card" style={{ maxInlineSize: 540 }}>
      <span className="gym-program-index" dir="ltr">404 / PROGRAM NOT FOUND</span>
      <h2 className="gym-card-title" style={{ fontSize: 22 }}>
        {lang === 'fa' ? 'این برنامه پیدا نشد.' : 'This program could not be found.'}
      </h2>
      <p className="gym-card-sub">
        {lang === 'fa'
          ? 'ممکن است آدرس تغییر کرده باشد. برنامه‌های آماده را ببین و مسیر مناسب خودت را انتخاب کن.'
          : 'The link may have changed. Browse ready-made programs to pick another plan.'}
      </p>
      {onBrowse && (
        <div>
          <button type="button" className="gym-btn gym-btn--primary" onClick={onBrowse}>
            {lang === 'fa' ? 'کاوش برنامه‌های تمرینی' : 'Browse programs'}
          </button>
        </div>
      )}
    </section>
  );
}

export type GymFitnessGoal = 'hypertrophy' | 'fat_loss' | 'strength' | 'endurance' | 'general_health';

export interface GymSmartSuggestionsProps {
  initialHeightCm?: number;
  initialWeightKg?: number;
  initialGoal?: GymFitnessGoal;
  suggestions: GymProgramSummary[];
  onApply?: (input: { heightCm: number; weightKg: number; bmi: number; goal: GymFitnessGoal }) => void;
  onOpenProgram?: (program: GymProgramSummary) => void;
  onOpenCatalog?: () => void;
  locale?: GymLocale;
}

export function GymSmartSuggestions({
  initialHeightCm = 175,
  initialWeightKg = 75,
  initialGoal = 'hypertrophy',
  suggestions,
  onApply,
  onOpenProgram,
  onOpenCatalog,
  locale,
}: GymSmartSuggestionsProps) {
  const lang = useGymLocale(locale);
  const [calibratorOpen, setCalibratorOpen] = useState(false);
  const [heightCm, setHeightCm] = useState(initialHeightCm);
  const [weightKg, setWeightKg] = useState(initialWeightKg);
  const [goal, setGoal] = useState<GymFitnessGoal>(initialGoal);

  const bmi = useMemo(() => {
    const h = Math.max(1.2, heightCm / 100);
    return Math.round((weightKg / (h * h)) * 10) / 10;
  }, [heightCm, weightKg]);

  const goalLabels: Record<GymFitnessGoal, { fa: string; en: string }> = {
    hypertrophy: { fa: 'هایپرتروفی و عضله‌سازی', en: 'Hypertrophy' },
    fat_loss: { fa: 'چربی‌سوزی و کات', en: 'Fat loss' },
    strength: { fa: 'افزایش رکورد و قدرت', en: 'Strength' },
    endurance: { fa: 'استقامت و چابکی', en: 'Endurance' },
    general_health: { fa: 'سلامت عمومی و قامت', en: 'General fitness' },
  };

  const rationale = useMemo(() => {
    if (lang === 'fa') {
      return `بر اساس شاخص توده بدنی ${formatDigits(String(bmi), 'fa')} و هدف «${goalLabels[goal].fa}»، برنامه‌های زیر بیشترین بازدهی را دارند.`;
    }
    return `Based on BMI ${bmi} and your "${goalLabels[goal].en}" goal, these programs give the best balance of volume and recovery.`;
  }, [bmi, goal, lang]);

  return (
    <section className="gym-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Sparkles width={18} height={18} aria-hidden="true" style={{ color: 'var(--gym-highlight)' }} />
          <h3 className="gym-card-title">{lang === 'fa' ? 'پیشنهاد برای شما' : 'Suggested for you'}</h3>
          <span className="gym-chip gym-chip--accent">
            {lang === 'fa' ? `BMI: ${formatDigits(String(bmi), 'fa')}` : `BMI: ${bmi}`}
          </span>
          <span className="gym-chip">{goalLabels[goal][lang]}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="gym-btn gym-btn--sm"
            onClick={() => setCalibratorOpen((v) => !v)}
          >
            <SlidersHorizontal width={14} height={14} aria-hidden="true" />
            <span>{lang === 'fa' ? 'شبیه‌ساز سریع' : 'Quick calibrator'}</span>
          </button>
          {onOpenCatalog && (
            <button type="button" className="gym-btn gym-btn--ghost gym-btn--sm" onClick={onOpenCatalog}>
              {lang === 'fa' ? 'بانک برنامه‌ها' : 'All programs'}
            </button>
          )}
        </div>
      </div>

      {calibratorOpen && (
        <div className="gym-card gym-card--soft" style={{ padding: 14 }}>
          <div className="gym-range-row">
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
              <span>
                {lang === 'fa'
                  ? `قد: ${formatDigits(String(heightCm), 'fa')} سانتی‌متر`
                  : `Height: ${heightCm} cm`}
              </span>
              <input
                type="range"
                min={140}
                max={215}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="gym-range"
              />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
              <span>
                {lang === 'fa'
                  ? `وزن: ${formatDigits(String(weightKg), 'fa')} کیلوگرم`
                  : `Weight: ${weightKg} kg`}
              </span>
              <input
                type="range"
                min={40}
                max={150}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="gym-range"
              />
            </label>
            <Field label={lang === 'fa' ? 'هدف ورزشی' : 'Training goal'}>
              <ChthSelect
                value={goal}
                onChange={(v) => setGoal(v as GymFitnessGoal)}
                options={Object.entries(goalLabels).map(([k, v]) => ({ value: k, label: v[lang] }))}
              />
            </Field>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setHeightCm(initialHeightCm);
                setWeightKg(initialWeightKg);
                setGoal(initialGoal);
              }}
            >
              {lang === 'fa' ? 'بازنشانی' : 'Reset'}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => onApply?.({ heightCm, weightKg, bmi, goal })}
            >
              {lang === 'fa' ? 'اعمال و به‌روزرسانی' : 'Apply'}
            </Button>
          </div>
        </div>
      )}

      <div className="gym-callout" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <Info width={16} height={16} aria-hidden="true" style={{ flexShrink: 0, marginBlockStart: 2 }} />
        <span>{rationale}</span>
      </div>

      <div className="gym-program-grid">
        {suggestions.map((program, idx) => (
          <GymProgramCard key={program.id} program={program} index={idx} onOpen={onOpenProgram} locale={lang} />
        ))}
      </div>
    </section>
  );
}

export interface GymPresetsExplorerProps {
  presets: GymProgramSummary[];
  onOpenPreset?: (preset: GymProgramSummary) => void;
  locale?: GymLocale;
}

export function GymPresetsExplorer({ presets, onOpenPreset, locale }: GymPresetsExplorerProps) {
  const lang = useGymLocale(locale);
  const [filter, setFilter] = useState('all');
  const levels = useMemo(
    () => Array.from(new Set(presets.map((p) => p.levelLabel).filter(Boolean))),
    [presets],
  );
  const filtered = filter === 'all' ? presets : presets.filter((p) => p.levelLabel === filter);

  return (
    <section className="gym-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h3 className="gym-card-title">{lang === 'fa' ? 'بانک برنامه‌های آماده' : 'Program library'}</h3>
        <div className="gym-meta-row" role="tablist">
          <button
            type="button"
            className={`gym-btn gym-btn--sm${filter === 'all' ? ' gym-btn--primary' : ''}`}
            onClick={() => setFilter('all')}
          >
            {lang === 'fa' ? 'همه' : 'All'}
          </button>
          {levels.map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`gym-btn gym-btn--sm${filter === lvl ? ' gym-btn--primary' : ''}`}
              onClick={() => setFilter(lvl)}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>
      <div className="gym-program-grid">
        {filtered.map((preset, idx) => (
          <GymProgramCard key={preset.id} program={preset} index={idx} onOpen={onOpenPreset} locale={lang} />
        ))}
      </div>
    </section>
  );
}

export interface GymProfileSuggestionsBannerProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  locale?: GymLocale;
}

export function GymProfileSuggestionsBanner({
  title,
  description,
  actionLabel,
  onAction,
  onDismiss,
  locale,
}: GymProfileSuggestionsBannerProps) {
  const lang = useGymLocale(locale);
  return (
    <aside className="gym-card gym-card--soft" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div style={{ display: 'grid', gap: 4, minInlineSize: 0, flex: '1 1 220px' }}>
        <strong style={{ fontSize: 14 }}>{title}</strong>
        <span className="gym-card-sub">{description}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {onAction && actionLabel && (
          <button type="button" className="gym-btn gym-btn--primary gym-btn--sm" onClick={onAction}>
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className="gym-icon-btn"
            aria-label={lang === 'fa' ? 'بستن' : 'Dismiss'}
            onClick={onDismiss}
          >
            <X width={15} height={15} aria-hidden="true" />
          </button>
        )}
      </div>
    </aside>
  );
}
