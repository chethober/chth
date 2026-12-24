import React, { useState } from 'react';
import { Check, Copy, Download, Share2, TrendingUp } from 'lucide-react';
import { formatDigits } from '../jalali.ts';
import { Segmented, Switch } from '../react/primitives.tsx';
import { BODY_PATHS } from './bodyPaths.ts';
import type {
  GymLocale,
  GymProgressionSuggestion,
  GymShareMetrics,
} from './types.ts';
import {
  MUSCLE_LABELS,
  formatProgressionSuggestion,
} from './types.ts';
import { useGymLocale } from './useGymLocale.ts';

export interface GymProgressionHintProps {
  suggestion: GymProgressionSuggestion | null;
  locale?: GymLocale;
}

export function GymProgressionHint({ suggestion, locale }: GymProgressionHintProps) {
  const lang = useGymLocale(locale);
  if (!suggestion) return null;
  return (
    <span className="gym-chip gym-chip--accent">
      <TrendingUp width={13} height={13} aria-hidden="true" />
      <span>{formatProgressionSuggestion(suggestion, lang)}</span>
    </span>
  );
}

export interface GymMuscleMapProps {
  /** Muscle key -> intensity level (0 = idle, 1 = low, 2 = medium, 3 = high). */
  muscles?: Record<string, number>;
  activeMuscles?: string[];
  view?: 'front' | 'back' | 'both';
  onSelectMuscle?: (muscle: string) => void;
  showLegend?: boolean;
  locale?: GymLocale;
}

export function GymMuscleMap({
  muscles = {},
  activeMuscles = [],
  view = 'both',
  onSelectMuscle,
  showLegend = true,
  locale,
}: GymMuscleMapProps) {
  const lang = useGymLocale(locale);
  const levelOf = (key: string): number => {
    const raw = muscles[key];
    if (typeof raw === 'number' && raw > 0) return Math.min(3, Math.max(1, Math.round(raw)));
    if (activeMuscles.includes(key)) return 2;
    return 0;
  };

  const renderSide = (side: 'front' | 'back') => {
    const data = BODY_PATHS[side];
    const sideLabel =
      side === 'front'
        ? lang === 'fa' ? 'نمای جلو' : 'Front'
        : lang === 'fa' ? 'نمای پشت' : 'Back';
    return (
      <figure key={side} className="gym-muscle-figure">
        <svg viewBox={data.viewBox} role="img" aria-label={sideLabel}>
          {data.outline.map((d, i) => (
            <path key={`o-${i}`} d={d} className="gym-muscle-outline" />
          ))}
          {Object.entries(data.muscles).map(([muscleKey, paths]) => {
            const level = levelOf(muscleKey);
            const label = MUSCLE_LABELS[muscleKey]?.[lang] ?? muscleKey;
            return (
              <g
                key={muscleKey}
                onClick={onSelectMuscle ? () => onSelectMuscle(muscleKey) : undefined}
              >
                <title>{label}</title>
                {paths.map((d, idx) => (
                  <path
                    key={`${muscleKey}-${idx}`}
                    d={d}
                    className="gym-muscle-path"
                    data-muscle={muscleKey}
                    data-level={level > 0 ? String(level) : undefined}
                  />
                ))}
              </g>
            );
          })}
        </svg>
        <figcaption className="gym-card-sub" style={{ fontSize: 12, fontWeight: 700 }}>
          {sideLabel}
        </figcaption>
      </figure>
    );
  };

  const highlighted = Object.keys({
    ...Object.fromEntries(activeMuscles.map((m) => [m, 2])),
    ...Object.fromEntries(Object.entries(muscles).filter(([, v]) => v > 0)),
  });

  return (
    <div className="gym-muscle-map">
      <div className="gym-muscle-svgs">
        {(view === 'front' || view === 'both') && renderSide('front')}
        {(view === 'back' || view === 'both') && renderSide('back')}
      </div>
      {showLegend && highlighted.length > 0 && (
        <div className="gym-muscle-legend">
          {highlighted.map((key) => (
            <span key={key} className="gym-chip gym-chip--accent">
              {MUSCLE_LABELS[key]?.[lang] ?? key}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export interface GymShareCardProps {
  metrics: GymShareMetrics;
  brandName?: string;
  onShare?: (metrics: GymShareMetrics, layout: 'summary' | 'stats') => void;
  onDownload?: (metrics: GymShareMetrics, layout: 'summary' | 'stats') => void;
  locale?: GymLocale;
}

/** Workout / monthly recap share card ported from apps/gym/src/frontend/shareCardUi.ts. */
export function GymShareCard({
  metrics,
  brandName = 'CHTH Gym',
  onShare,
  onDownload,
  locale,
}: GymShareCardProps) {
  const lang = useGymLocale(locale);
  const [layout, setLayout] = useState<'summary' | 'stats'>('summary');
  const [showMap, setShowMap] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [copied, setCopied] = useState(false);

  const shareText =
    lang === 'fa'
      ? `${metrics.title} · ${metrics.dateLabel} · ${formatDigits(String(metrics.totalSets), 'fa')} ست · ${formatDigits(String(metrics.totalVolumeKg), 'fa')} کیلوگرم`
      : `${metrics.title} · ${metrics.dateLabel} · ${metrics.totalSets} sets · ${metrics.totalVolumeKg} kg`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard denial in headless browsers */
    }
  };

  return (
    <section className="gym-card">
      <div className="gym-share-preview">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <strong style={{ fontSize: 17, display: 'block' }}>{metrics.title}</strong>
            <span style={{ fontSize: 12, color: '#a1a1aa' }}>{metrics.dateLabel}</span>
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#fbbf24' }}>{brandName}</span>
        </div>

        <div className="gym-share-stats">
          <div>
            <div className="gym-share-stat-value">{formatDigits(String(metrics.totalSets), lang)}</div>
            <div className="gym-share-stat-label">{lang === 'fa' ? 'ست' : 'Sets'}</div>
          </div>
          {showVolume && (
            <div>
              <div className="gym-share-stat-value">{formatDigits(String(Math.round(metrics.totalVolumeKg)), lang)}</div>
              <div className="gym-share-stat-label">{lang === 'fa' ? 'کیلوگرم' : 'kg volume'}</div>
            </div>
          )}
          {metrics.durationMinutes != null && (
            <div>
              <div className="gym-share-stat-value">{formatDigits(String(metrics.durationMinutes), lang)}</div>
              <div className="gym-share-stat-label">{lang === 'fa' ? 'دقیقه' : 'min'}</div>
            </div>
          )}
        </div>

        {layout === 'summary' && metrics.exercises.length > 0 && (
          <div style={{ display: 'grid', gap: 6, fontSize: 12 }}>
            {metrics.exercises.slice(0, 5).map((ex) => (
              <div key={ex.name} style={{ display: 'flex', justifyContent: 'space-between', borderBlockEnd: '1px solid rgba(255,255,255,0.08)', paddingBlockEnd: 4 }}>
                <span>{ex.name}</span>
                <span style={{ color: '#fbbf24' }}>
                  {lang === 'fa' ? `${formatDigits(String(ex.sets), 'fa')} ست` : `${ex.sets} sets`}
                </span>
              </div>
            ))}
          </div>
        )}

        {showMap && (
          <div data-theme="dark">
            <GymMuscleMap muscles={metrics.muscles} view="both" showLegend={false} locale={lang} />
          </div>
        )}
      </div>

      <Segmented
        label={lang === 'fa' ? 'قالب تصویر' : 'Card layout'}
        value={layout}
        onChange={setLayout}
        options={[
          { value: 'summary', label: lang === 'fa' ? 'خلاصه' : 'Summary' },
          { value: 'stats', label: lang === 'fa' ? 'آمار' : 'Stats' },
        ]}
      />

      <div style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600 }}>
          <span>{lang === 'fa' ? 'نمایش نقشه عضلات' : 'Show muscle map'}</span>
          <Switch
            checked={showMap}
            onChange={setShowMap}
            label={lang === 'fa' ? 'نمایش نقشه عضلات' : 'Show muscle map'}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600 }}>
          <span>{lang === 'fa' ? 'نمایش حجم تمرین' : 'Show total volume'}</span>
          <Switch
            checked={showVolume}
            onChange={setShowVolume}
            label={lang === 'fa' ? 'نمایش حجم تمرین' : 'Show total volume'}
          />
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {onShare && (
          <button
            type="button"
            className="gym-btn gym-btn--primary gym-btn--sm"
            onClick={() => onShare(metrics, layout)}
          >
            <Share2 width={14} height={14} aria-hidden="true" />
            <span>{lang === 'fa' ? 'اشتراک‌گذاری' : 'Share'}</span>
          </button>
        )}
        {onDownload && (
          <button
            type="button"
            className="gym-btn gym-btn--sm"
            onClick={() => onDownload(metrics, layout)}
          >
            <Download width={14} height={14} aria-hidden="true" />
            <span>{lang === 'fa' ? 'ذخیره تصویر' : 'Save image'}</span>
          </button>
        )}
        <button type="button" className="gym-btn gym-btn--ghost gym-btn--sm" onClick={() => void handleCopy()}>
          {copied ? <Check width={14} height={14} aria-hidden="true" /> : <Copy width={14} height={14} aria-hidden="true" />}
          <span>{copied ? (lang === 'fa' ? 'کپی شد' : 'Copied') : (lang === 'fa' ? 'کپی متن' : 'Copy text')}</span>
        </button>
      </div>
    </section>
  );
}
