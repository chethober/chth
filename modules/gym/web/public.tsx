import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Notice,
  StorefrontHero,
  formatMoney,
  formatNumber,
  useLocale,
} from '@chth/ui';
import {
  GymPublicProgramsGrid,
  GymWeeklyPlanGrid,
  MUSCLE_LABELS,
  type GymProgramSummary,
  type GymWeeklySlot,
} from '@chth/ui/gym';
import { formatClock } from '@chth/ui/jalali';
import fa from '../src/i18n/fa.json' with { type: 'json' };
import en from '../src/i18n/en.json' with { type: 'json' };
import { computeBmiSuggestion } from '../src/logic.ts';
import { gymRepo } from './repo.ts';

export interface GymPublicPanelProps {
  businessName?: string;
  tagline?: string;
  logoUrl?: string;
  sharedToken?: string;
  sections?: { id: string; enabled: boolean }[];
  showBmi?: boolean;
  onNavigate?: (path: string) => void;
}

export default function GymPublicPanel({
  businessName,
  tagline,
  logoUrl,
  sharedToken,
  sections,
  showBmi = true,
  onNavigate,
}: GymPublicPanelProps) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = (key: keyof typeof fa) => (lang === 'en' ? en[key] : fa[key]) || key;
  const money = (v: number) => formatMoney(Number(v || 0), { currency: 'IRT', locale });

  const [plans, setPlans] = useState<Record<string, any>[]>([]);
  const [programs, setPrograms] = useState<Record<string, any>[]>([]);
  const [programExercises, setProgramExercises] = useState<Record<string, any>[]>([]);
  const [classes, setClasses] = useState<{ classes: Record<string, any>[]; schedules: Record<string, any>[] }>({
    classes: [],
    schedules: [],
  });
  const [equipment, setEquipment] = useState<Record<string, any>[]>([]);
  const [shared, setShared] = useState<Record<string, any> | null>(null);
  const [sharedError, setSharedError] = useState(false);

  const [heightCm, setHeightCm] = useState('175');
  const [weightKg, setWeightKg] = useState('72');
  const bmi = computeBmiSuggestion(Number(heightCm), Number(weightKg));

  useEffect(() => {
    if (sharedToken) {
      setSharedError(false);
      void gymRepo
        .getSharedRoutine(sharedToken)
        .then((res) => setShared(res.data))
        .catch(() => setSharedError(true));
      return;
    }

    void Promise.all([
      gymRepo.listPlans(false).catch(() => ({ data: [] })),
      gymRepo.listPrograms().catch(() => ({ programs: [], exercises: [] })),
      gymRepo.listClasses().catch(() => ({ classes: [], schedules: [] })),
      gymRepo.listEquipment().catch(() => ({ data: [] })),
    ]).then(([pl, pr, cls, eq]) => {
      setPlans(pl.data ?? []);
      setPrograms((pr.programs ?? []).filter((p: any) => p.is_public !== 0));
      setProgramExercises(pr.exercises ?? []);
      setClasses({ classes: cls.classes ?? [], schedules: cls.schedules ?? [] });
      setEquipment(eq.data ?? []);
    });
  }, [sharedToken]);

  const difficultyLabel = (d: unknown) =>
    d === 'beginner'
      ? lang === 'fa' ? 'مبتدی' : 'Beginner'
      : d === 'advanced'
        ? lang === 'fa' ? 'پیشرفته' : 'Advanced'
        : lang === 'fa' ? 'متوسط' : 'Intermediate';

  const goalLabel = (g: unknown) => {
    const s = String(g || '');
    const map: Record<string, { fa: string; en: string }> = {
      strength: { fa: 'قدرتی', en: 'Strength' },
      fat_loss: { fa: 'چربی‌سوزی', en: 'Fat loss' },
      muscle_gain: { fa: 'عضله‌سازی', en: 'Muscle gain' },
      general_fitness: { fa: 'تناسب اندام عمومی', en: 'General fitness' },
      low_impact_conditioning: { fa: 'هوازی کم‌فشار', en: 'Low-impact conditioning' },
    };
    return map[s]?.[lang] ?? s;
  };

  const zoneLabel = (z: unknown) => {
    const s = String(z || '');
    const map: Record<string, { fa: string; en: string }> = {
      cardio: { fa: 'هوازی', en: 'Cardio' },
      main: { fa: 'سالن اصلی', en: 'Main floor' },
      weights: { fa: 'وزنه', en: 'Free weights' },
    };
    return map[s]?.[lang] ?? s;
  };

  if (sharedToken) {
    return (
      <div className="sf-section" style={{ display: 'grid', gap: 16 }}>
        <StorefrontHero
          businessName={shared?.title || t('public.shared_routine_title')}
          eyebrow={t('public.shared_routine_title')}
          tagline={shared?.notes || undefined}
          logoUrl={logoUrl}
        />
        {sharedError ? (
          <Notice tone="danger">{t('public.shared_not_found')}</Notice>
        ) : !shared ? (
          <Notice>{t('common.loading')}</Notice>
        ) : (
          <Card
            title={shared.title}
            subtitle={`${difficultyLabel(shared.difficulty)} · ${formatNumber(Number(shared.weeks || 4), locale)}${lang === 'fa' ? ' هفته' : 'w'}`}
          >
            {(shared.exercises ?? []).length === 0 ? (
              <EmptyState title={t('exercises.empty')} />
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {(shared.exercises ?? []).map((ex: any) => (
                  <div
                    key={ex.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingBlock: 8,
                      borderBlockEnd: '1px solid var(--chth-border)',
                    }}
                  >
                    <div>
                      <strong>{ex.name}</strong>
                      <div style={{ fontSize: 12, opacity: 0.75 }}>
                        {MUSCLE_LABELS[String(ex.muscle_group)]?.[lang] ?? ex.muscle_group} · {ex.equipment}
                      </div>
                    </div>
                    <Badge tone="neutral">
                      {formatNumber(Number(ex.target_sets || 3), locale)} × {formatNumber(Number(ex.target_reps || 10), locale)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    );
  }

  const programCards: GymProgramSummary[] = programs.map((p) => {
    const exCount = programExercises.filter((e) => e.program_id === p.id).length;
    return {
      id: String(p.id),
      title: String(p.title),
      description: goalLabel(p.goal),
      levelLabel: difficultyLabel(p.difficulty),
      durationMinutes: 45,
      exerciseCount: exCount,
      goal: goalLabel(p.goal),
    };
  });

  const weeklySlots: GymWeeklySlot[] = classes.schedules.map((sc, idx) => ({
    id: String(sc.id || idx),
    dayIndex: (Number(sc.weekday ?? 0) + 1) % 7,
    routineId: String(sc.staff_id || idx),
    title: String(sc.coach_name || (lang === 'fa' ? 'کلاس گروهی' : 'Group class')),
    timeLabel: `${formatClock(String(sc.start_time || ''), lang)}–${formatClock(String(sc.end_time || ''), lang)}`,
    status: 'scheduled',
  }));

  const notices = equipment.filter((e) => e.status !== 'ok');

  const sectionMap: Record<string, React.ReactNode> = {
    hero: (
      <StorefrontHero
        key="hero"
        businessName={businessName || t('title')}
        eyebrow={t('public.hero_eyebrow')}
        tagline={tagline}
        logoUrl={logoUrl}
        actions={
          <button
            type="button"
            className="sf-pill-btn sf-pill-btn--primary"
            onClick={() => onNavigate?.('/book')}
          >
            {t('classes.book')}
          </button>
        }
      />
    ),
    plans: (
      <section key="plans" className="sf-section">
        <h2>{t('public.plans_title')}</h2>
        {plans.length === 0 ? (
          <EmptyState title={t('plans.empty')} />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {plans.map((p) => (
              <Card key={p.id} title={p.name}>
                <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>
                  {money(Number(p.price_toman || 0))}
                </div>
                <div style={{ fontSize: 13, opacity: 0.8 }}>
                  {formatNumber(Number(p.duration_days || 30), locale)} {t('public.days')} ·{' '}
                  {p.session_limit
                    ? `${formatNumber(Number(p.session_limit), locale)} ${t('public.sessions')}`
                    : t('public.unlimited')}
                </div>
                {p.description && <p style={{ fontSize: 13, marginTop: 8, marginBottom: 0 }}>{p.description}</p>}
              </Card>
            ))}
          </div>
        )}
      </section>
    ),
    programs: (
      <section key="programs" className="sf-section">
        <h2>{t('public.programs_title')}</h2>
        {programCards.length === 0 ? (
          <EmptyState title={t('programs.empty')} />
        ) : (
          <GymPublicProgramsGrid programs={programCards} locale={lang} />
        )}
      </section>
    ),
    timetable: (
      <section key="timetable" className="sf-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>{t('public.timetable_title')}</h2>
          <Button size="sm" variant="primary" onClick={() => onNavigate?.('/book')}>
            {t('classes.book')}
          </Button>
        </div>
        {weeklySlots.length === 0 ? (
          <EmptyState title={t('classes.empty')} />
        ) : (
          <GymWeeklyPlanGrid slots={weeklySlots} locale={lang} />
        )}
      </section>
    ),
    bmi: showBmi ? (
      <section key="bmi" className="sf-section">
        <Card title={t('public.bmi_title')}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, alignItems: 'end' }}>
            <Field label={t('public.height_cm')}>
              <Input type="number" min="100" max="240" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} />
            </Field>
            <Field label={t('public.weight_kg')}>
              <Input type="number" min="30" max="250" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} />
            </Field>
            {bmi && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                <Badge tone="neutral">BMI: {formatNumber(bmi.bmi, locale)}</Badge>
                <span style={{ fontSize: 13 }}>{lang === 'fa' ? bmi.recommendedFocus.fa : bmi.recommendedFocus.en}</span>
              </div>
            )}
          </div>
        </Card>
      </section>
    ) : null,
    notices: notices.length > 0 ? (
      <section key="notices" className="sf-section">
        <h2>{t('public.notices_title')}</h2>
        <div style={{ display: 'grid', gap: 8 }}>
          {notices.map((eq) => (
            <Notice key={eq.id} tone={eq.status === 'out_of_service' ? 'danger' : 'warning'}>
              <strong>{eq.name}</strong> ({zoneLabel(eq.zone)}) — {t(`equipment.status.${eq.status}` as keyof typeof fa)}
            </Notice>
          ))}
        </div>
      </section>
    ) : null,
  };

  const orderedSections = sections && sections.length > 0
    ? sections
    : [
        { id: 'hero', enabled: true },
        { id: 'plans', enabled: true },
        { id: 'programs', enabled: true },
        { id: 'timetable', enabled: true },
        { id: 'bmi', enabled: true },
        { id: 'notices', enabled: true },
      ];

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {orderedSections.filter((s) => s.enabled).map((s) => sectionMap[s.id] ?? null)}
    </div>
  );
}
