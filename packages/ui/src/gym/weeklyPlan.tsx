import React, { useState } from 'react';
import { GripVertical, Play, Plus, Trash2 } from 'lucide-react';
import { formatDigits } from '../jalali.ts';
import type { GymLocale, GymWeeklyRoutine, GymWeeklySlot } from './types.ts';
import { useGymLocale } from './useGymLocale.ts';

const WEEKDAYS_FA = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
const WEEKDAYS_EN = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export interface GymWeeklyPlanGridProps {
  routines?: GymWeeklyRoutine[];
  slots: GymWeeklySlot[];
  /** 0 = Saturday .. 6 = Friday */
  todayIndex?: number;
  dayLabels?: string[];
  onAssign?: (dayIndex: number, routine: GymWeeklyRoutine) => void;
  onRemoveSlot?: (slotId: string) => void;
  onStartSlot?: (slot: GymWeeklySlot) => void;
  emptyDayLabel?: string;
  locale?: GymLocale;
}

/**
 * Saturday-first 7-day recurring grid ported from apps/gym/src/frontend/weeklyPlanUi.ts.
 * Reusable for workout plans, gym class timetables, daily agendas, and staff shifts.
 */
export function GymWeeklyPlanGrid({
  routines = [],
  slots,
  todayIndex,
  dayLabels,
  onAssign,
  onRemoveSlot,
  onStartSlot,
  emptyDayLabel,
  locale,
}: GymWeeklyPlanGridProps) {
  const lang = useGymLocale(locale);
  const labels = dayLabels ?? (lang === 'fa' ? WEEKDAYS_FA : WEEKDAYS_EN);
  const [selectedRoutineId, setSelectedRoutineId] = useState<string | null>(null);
  const [dropDay, setDropDay] = useState<number | null>(null);

  const selectedRoutine = routines.find((r) => r.id === selectedRoutineId) ?? null;

  const assignTo = (dayIndex: number, routine: GymWeeklyRoutine | null) => {
    if (!routine || !onAssign) return;
    onAssign(dayIndex, routine);
    setSelectedRoutineId(null);
    setDropDay(null);
  };

  return (
    <div className="gym-scope" style={{ display: 'grid', gap: 12 }}>
      {routines.length > 0 && (
        <div className="gym-wp-tray" role="toolbar" aria-label={lang === 'fa' ? 'برنامه‌های قابل انتخاب' : 'Selectable items'}>
          {routines.map((routine) => {
            const active = selectedRoutineId === routine.id;
            return (
              <button
                key={routine.id}
                type="button"
                className="gym-wp-chip"
                aria-pressed={active}
                draggable={Boolean(onAssign)}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', routine.id);
                  setSelectedRoutineId(routine.id);
                }}
                onDragEnd={() => setDropDay(null)}
                onClick={() => setSelectedRoutineId(active ? null : routine.id)}
              >
                <GripVertical width={14} height={14} aria-hidden="true" style={{ opacity: 0.55 }} />
                <span>{routine.title}</span>
                {routine.meta && (
                  <span style={{ fontSize: 11, opacity: 0.75 }}>{routine.meta}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="gym-week-grid">
        {labels.slice(0, 7).map((dayName, dayIndex) => {
          const daySlots = slots.filter((s) => s.dayIndex === dayIndex);
          const isToday = todayIndex === dayIndex;
          const isReady = selectedRoutine !== null && Boolean(onAssign);
          return (
            <section
              key={dayName}
              className={`gym-day-card${isToday ? ' is-today' : ''}${dropDay === dayIndex || isReady ? ' is-drop-ready' : ''}`}
              onDragOver={(e) => {
                if (!onAssign) return;
                e.preventDefault();
                setDropDay(dayIndex);
              }}
              onDragLeave={() => setDropDay((cur) => (cur === dayIndex ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                const rid = e.dataTransfer.getData('text/plain') || selectedRoutineId;
                const found = routines.find((r) => r.id === rid) ?? null;
                assignTo(dayIndex, found);
              }}
            >
              <header className="gym-day-head">
                <span className="gym-day-name">{dayName}</span>
                {isToday && (
                  <span className="gym-chip gym-chip--accent">
                    {lang === 'fa' ? 'امروز' : 'Today'}
                  </span>
                )}
              </header>

              <div style={{ display: 'grid', gap: 6, flex: 1 }}>
                {daySlots.length === 0 ? (
                  <span className="gym-card-sub" style={{ fontSize: 12 }}>
                    {emptyDayLabel ?? (lang === 'fa' ? 'استراحت' : 'Rest')}
                  </span>
                ) : (
                  daySlots.map((slot) => (
                    <div
                      key={slot.id}
                      className={`gym-slot${slot.status === 'done' ? ' is-done' : slot.status === 'missed' ? ' is-missed' : ''}`}
                    >
                      <div style={{ minInlineSize: 0, display: 'grid' }}>
                        <span className="gym-slot-title">{slot.title}</span>
                        {slot.timeLabel && (
                          <span dir="ltr" style={{ fontSize: 11, opacity: 0.78 }}>
                            {formatDigits(slot.timeLabel, lang)}
                          </span>
                        )}
                      </div>
                      <span className="gym-slot-actions">
                        {onStartSlot && (
                          <button
                            type="button"
                            className="gym-icon-btn"
                            aria-label={lang === 'fa' ? 'شروع' : 'Start'}
                            onClick={() => onStartSlot(slot)}
                          >
                            <Play width={13} height={13} aria-hidden="true" />
                          </button>
                        )}
                        {onRemoveSlot && (
                          <button
                            type="button"
                            className="gym-icon-btn"
                            aria-label={lang === 'fa' ? 'حذف' : 'Remove'}
                            onClick={() => onRemoveSlot(slot.id)}
                          >
                            <Trash2 width={13} height={13} aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {selectedRoutine && onAssign && (
                <button
                  type="button"
                  className="gym-btn gym-btn--sm"
                  onClick={() => assignTo(dayIndex, selectedRoutine)}
                >
                  <Plus width={13} height={13} aria-hidden="true" />
                  <span>{lang === 'fa' ? 'افزودن به این روز' : 'Place here'}</span>
                </button>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
