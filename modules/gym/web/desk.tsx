import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Notice,
  formatNumber,
  useLocale,
} from '@chth/ui';
import { GymWeeklyPlanGrid, type GymWeeklySlot } from '@chth/ui/gym';
import { formatClock, formatTime24h } from '@chth/ui/jalali';
import fa from '../src/i18n/fa.json' with { type: 'json' };
import en from '../src/i18n/en.json' with { type: 'json' };
import { gymRepo } from './repo.ts';

export default function GymDeskPanel() {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = (key: keyof typeof fa) => (lang === 'en' ? en[key] : fa[key]) || key;

  const [identifier, setIdentifier] = useState('');
  const [capacity, setCapacity] = useState({ active: 0, max: 60 });
  const [attendance, setAttendance] = useState<Record<string, any>[]>([]);
  const [classes, setClasses] = useState<{ schedules: Record<string, any>[]; classes: Record<string, any>[] }>({
    schedules: [],
    classes: [],
  });
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'warning'; text: string } | null>(null);

  const load = async () => {
    try {
      const [att, cls] = await Promise.all([
        gymRepo.listAttendance(),
        gymRepo.listClasses().catch(() => ({ schedules: [], classes: [] })),
      ]);
      setAttendance(att.data ?? []);
      if (att.capacity) setCapacity(att.capacity);
      setClasses({ schedules: cls.schedules ?? [], classes: cls.classes ?? [] });
    } catch (e: any) {
      setFeedback({ tone: 'danger', text: e?.message || t('common.error') });
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    setFeedback(null);
    try {
      const res = await gymRepo.checkIn({ identifier: identifier.trim() });
      setCapacity(res.capacity);
      setIdentifier('');
      setFeedback({
        tone: 'success',
        text: `${t('checkin.success')} · ${t('checkin.streak')}: ${formatNumber(res.streak, locale)}`,
      });
      await load();
    } catch (err: any) {
      const reason = err?.reason;
      const msg =
        reason === 'anti_passback'
          ? t('checkin.anti_passback')
          : reason === 'membership_expired'
            ? t('checkin.expired')
            : reason === 'membership_frozen'
              ? t('checkin.frozen')
              : reason === 'no_sessions_left'
                ? t('checkin.no_sessions')
                : err?.message || t('common.error');
      setFeedback({ tone: reason === 'anti_passback' ? 'warning' : 'danger', text: msg });
    }
  };

  const weeklySlots: GymWeeklySlot[] = classes.schedules.map((sc, idx) => ({
    id: String(sc.id || idx),
    dayIndex: (Number(sc.weekday ?? 0) + 1) % 7,
    routineId: String(sc.staff_id || idx),
    title: String(sc.coach_name || (lang === 'fa' ? 'کلاس گروهی' : 'Group class')),
    timeLabel: `${formatClock(String(sc.start_time || ''), lang)}–${formatClock(String(sc.end_time || ''), lang)}`,
    status: 'scheduled',
  }));

  const pct = capacity.max > 0 ? Math.min(100, Math.round((capacity.active / capacity.max) * 100)) : 0;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card
        title={t('checkin.title')}
        subtitle={t('checkin.capacity')}
        actions={
          <Badge tone={pct >= 90 ? 'danger' : pct >= 70 ? 'warning' : 'positive'}>
            {formatNumber(capacity.active, locale)} / {formatNumber(capacity.max, locale)}
          </Badge>
        }
      >
        <div
          style={{
            height: 8,
            borderRadius: 999,
            background: 'var(--chth-surface-muted, rgba(128,128,128,0.18))',
            overflow: 'hidden',
            marginBottom: 14,
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${pct}%`,
              background: pct >= 90 ? 'var(--chth-danger, #dc2626)' : 'var(--chth-ink, #18181b)',
              transition: 'width 180ms ease',
            }}
          />
        </div>

        <form onSubmit={(e) => void handleCheckIn(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 240px' }}>
            <Field label={t('checkin.identifier')}>
              <Input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="GYM-XXXXXX / 0912..."
                required
              />
            </Field>
          </div>
          <Button variant="primary" type="submit">{t('checkin.submit')}</Button>
        </form>

        {feedback && (
          <div style={{ marginTop: 12 }}>
            <Notice tone={feedback.tone}>{feedback.text}</Notice>
          </div>
        )}
      </Card>

      <Card title={t('checkin.recent')}>
        {attendance.length === 0 ? (
          <EmptyState title={t('checkin.empty')} />
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {attendance.slice(0, 20).map((row) => (
              <div
                key={row.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  paddingBlock: 8,
                  borderBlockEnd: '1px solid var(--chth-border)',
                }}
              >
                <div>
                  <strong>{row.customer_name || row.customer_id}</strong>
                  <div style={{ fontSize: 12, opacity: 0.8 }}>
                    <span dir="ltr">{formatTime24h(String(row.checked_in_at || ''), 'Asia/Tehran', lang)}</span>
                    {row.method ? ` · ${row.method}` : ''}
                  </div>
                </div>
                {row.checked_out_at ? (
                  <Badge tone="neutral">{t('checkin.checkout')}</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void gymRepo
                        .checkOut({ attendance_id: row.id })
                        .then(() => {
                          setFeedback({ tone: 'success', text: t('checkout.success') });
                          return load();
                        })
                        .catch((err) => setFeedback({ tone: 'danger', text: err.message }));
                    }}
                  >
                    {t('checkin.checkout')}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title={t('classes.title')}>
        {weeklySlots.length === 0 ? (
          <EmptyState title={t('classes.empty')} />
        ) : (
          <GymWeeklyPlanGrid slots={weeklySlots} locale={lang} />
        )}
      </Card>
    </div>
  );
}
