import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ChthCombobox,
  ChthSelect,
  EmptyState,
  Field,
  Input,
  Notice,
  Switch,
  WorkspaceTabs,
  formatMoney,
  formatNumber,
  useLocale,
} from '@chth/ui';
import { GymShareCard, MUSCLE_LABELS } from '@chth/ui/gym';
import { formatDisplayDate } from '@chth/ui/jalali';
import fa from '../src/i18n/fa.json' with { type: 'json' };
import en from '../src/i18n/en.json' with { type: 'json' };
import { gymRepo } from './repo.ts';

type AdminTab = 'members' | 'exercises' | 'coach' | 'equipment' | 'settings';

export default function GymAdminPanel() {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = (key: keyof typeof fa) => (lang === 'en' ? en[key] : fa[key]) || key;
  const money = (v: number) => formatMoney(Number(v || 0), { currency: 'IRT', locale });

  const [tab, setTab] = useState<AdminTab>('members');
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);

  // Data
  const [plans, setPlans] = useState<Record<string, any>[]>([]);
  const [memberships, setMemberships] = useState<Record<string, any>[]>([]);
  const [customers, setCustomers] = useState<Record<string, any>[]>([]);
  const [exercises, setExercises] = useState<Record<string, any>[]>([]);
  const [programs, setPrograms] = useState<Record<string, any>[]>([]);
  const [assignments, setAssignments] = useState<Record<string, any>[]>([]);
  const [equipment, setEquipment] = useState<Record<string, any>[]>([]);
  const [maintenance, setMaintenance] = useState<Record<string, any>[]>([]);
  const [settings, setSettings] = useState({
    max_capacity: 60,
    anti_passback_minutes: 30,
    nutrition_lite_enabled: false,
    leaderboard_enabled: false,
  });

  // Forms
  const [planName, setPlanName] = useState('');
  const [planPrice, setPlanPrice] = useState('1500000');
  const [planDays, setPlanDays] = useState('30');
  const [planSessions, setPlanSessions] = useState('');
  const [assignCust, setAssignCust] = useState('');
  const [assignPlan, setAssignPlan] = useState('');
  const [payRef, setPayRef] = useState('');

  const [exName, setExName] = useState('');
  const [exMuscle, setExMuscle] = useState('chest');
  const [exEquip, setExEquip] = useState('barbell');
  const [prgTitle, setPrgTitle] = useState('');
  const [prgGoal, setPrgGoal] = useState('strength');
  const [prgDiff, setPrgDiff] = useState('intermediate');
  const [prgWeeks, setPrgWeeks] = useState('6');

  const [coachCust, setCoachCust] = useState('');
  const [coachPrg, setCoachPrg] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [metricWeight, setMetricWeight] = useState('');
  const [metricFat, setMetricFat] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [progress, setProgress] = useState<Awaited<ReturnType<typeof gymRepo.getProgress>> | null>(null);

  const [eqName, setEqName] = useState('');
  const [eqZone, setEqZone] = useState('main');
  const [mntEqId, setMntEqId] = useState('');
  const [mntIssue, setMntIssue] = useState('');

  const loadAll = async () => {
    try {
      const [pl, mb, cu, ex, pr, as, eq, mn, st] = await Promise.all([
        gymRepo.listPlans(true),
        gymRepo.listMemberships(),
        gymRepo.listCustomers().catch(() => ({ data: [] })),
        gymRepo.listExercises(),
        gymRepo.listPrograms(),
        gymRepo.listAssignments().catch(() => ({ data: [] })),
        gymRepo.listEquipment(),
        gymRepo.listMaintenance().catch(() => ({ data: [] })),
        gymRepo.getSettings(),
      ]);
      setPlans(pl.data ?? []);
      setMemberships(mb.data ?? []);
      setCustomers(cu.data ?? []);
      setExercises(ex.data ?? []);
      setPrograms(pr.programs ?? []);
      setAssignments(as.data ?? []);
      setEquipment(eq.data ?? []);
      setMaintenance(mn.data ?? []);
      if (st.data) {
        setSettings({
          max_capacity: Number(st.data.max_capacity || 60),
          anti_passback_minutes: Number(st.data.anti_passback_minutes ?? 30),
          nutrition_lite_enabled: Boolean(st.data.nutrition_lite_enabled),
          leaderboard_enabled: Boolean(st.data.leaderboard_enabled),
        });
      }
      if (!assignPlan && pl.data?.[0]?.id) setAssignPlan(String(pl.data[0].id));
      if (!assignCust && cu.data?.[0]?.id) setAssignCust(String(cu.data[0].id));
      if (!coachCust && cu.data?.[0]?.id) setCoachCust(String(cu.data[0].id));
      if (!coachPrg && pr.programs?.[0]?.id) setCoachPrg(String(pr.programs[0].id));
      if (!mntEqId && eq.data?.[0]?.id) setMntEqId(String(eq.data[0].id));
    } catch (e: any) {
      setNotice({ tone: 'danger', text: e?.message || t('common.error') });
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!coachCust || tab !== 'coach') return;
    void gymRepo.getProgress(coachCust).then(setProgress).catch(() => setProgress(null));
  }, [coachCust, tab]);

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'members', label: t('tabs.members') },
    { id: 'exercises', label: t('tabs.exercises') },
    { id: 'coach', label: t('tabs.coach') },
    { id: 'equipment', label: t('tabs.equipment') },
    { id: 'settings', label: t('tabs.settings') },
  ];

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <WorkspaceTabs
        label={lang === 'fa' ? 'بخش‌های مدیریت باشگاه' : 'Gym admin sections'}
        value={tab}
        onChange={setTab}
        tabs={tabs}
      />

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {tab === 'members' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={t('plans.title')}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void gymRepo
                  .createPlan({
                    name: planName,
                    price_toman: Number(planPrice || 0),
                    duration_days: Number(planDays || 30),
                    session_limit: planSessions.trim() ? Number(planSessions) : null,
                  })
                  .then(() => {
                    setPlanName('');
                    setPlanSessions('');
                    setNotice({ tone: 'success', text: t('common.save') });
                    return loadAll();
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 14 }}
            >
              <Field label={t('plans.name')}>
                <Input value={planName} onChange={(e) => setPlanName(e.target.value)} required />
              </Field>
              <Field label={t('plans.price')}>
                <Input type="number" min="0" value={planPrice} onChange={(e) => setPlanPrice(e.target.value)} required />
              </Field>
              <Field label={t('plans.duration')}>
                <Input type="number" min="1" value={planDays} onChange={(e) => setPlanDays(e.target.value)} required />
              </Field>
              <Field label={t('plans.sessions')}>
                <Input type="number" min="1" value={planSessions} onChange={(e) => setPlanSessions(e.target.value)} />
              </Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <Button variant="primary" type="submit">{t('plans.add')}</Button>
              </div>
            </form>

            {plans.length === 0 ? (
              <EmptyState title={t('plans.empty')} />
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {plans.map((p) => (
                  <div
                    key={p.id}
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
                      <strong>{p.name}</strong>
                      <div style={{ fontSize: 13, opacity: 0.8 }}>
                        {formatNumber(Number(p.duration_days || 30), locale)} {t('public.days')} ·{' '}
                        {p.session_limit ? `${formatNumber(Number(p.session_limit), locale)} ${t('public.sessions')}` : t('public.unlimited')}
                      </div>
                    </div>
                    <Badge tone="neutral">{money(Number(p.price_toman || 0))}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title={t('memberships.title')}
            actions={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void gymRepo
                    .remindExpiring(7)
                    .then((r) => setNotice({ tone: 'info', text: `${t('memberships.remind')}: ${formatNumber(r.count, locale)}` }))
                    .catch((e) => setNotice({ tone: 'danger', text: e.message }));
                }}
              >
                {t('memberships.remind')}
              </Button>
            }
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void gymRepo
                  .createMembership({ customer_id: assignCust, plan_id: assignPlan, external_payment_ref: payRef })
                  .then((r) => {
                    setPayRef('');
                    setNotice({ tone: 'success', text: `QR: ${r.checkin_code} · ${r.expires_at}` });
                    return loadAll();
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 14 }}
            >
              <Field label={t('memberships.customer')}>
                <ChthCombobox
                  value={assignCust}
                  onChange={setAssignCust}
                  required
                  options={[
                    { value: '', label: '—' },
                    ...customers.map((c) => ({ value: c.id, label: c.name || c.phone || c.id })),
                  ]}
                />
              </Field>
              <Field label={t('memberships.plan')}>
                <ChthCombobox
                  value={assignPlan}
                  onChange={setAssignPlan}
                  required
                  options={[
                    { value: '', label: '—' },
                    ...plans.map((p) => ({ value: p.id, label: `${p.name} (${money(Number(p.price_toman || 0))})` })),
                  ]}
                />
              </Field>
              <Field label={t('memberships.payment_ref')}>
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
              </Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <Button variant="primary" type="submit">{t('memberships.assign')}</Button>
              </div>
            </form>

            {memberships.length === 0 ? (
              <EmptyState title={t('memberships.empty')} />
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {memberships.map((m) => (
                  <div
                    key={m.id}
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
                      <strong>{m.customer_name || m.customer_id}</strong> · {m.plan_name || m.plan_id}
                      <div style={{ fontSize: 12, opacity: 0.8 }}>
                        <span dir="ltr">{m.checkin_code}</span> · {formatDisplayDate(String(m.expires_at || ''), lang)}
                        {m.remaining_sessions !== null && m.remaining_sessions !== undefined
                          ? ` · ${formatNumber(Number(m.remaining_sessions), locale)} ${t('public.sessions')}`
                          : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Badge tone={m.status === 'active' ? 'positive' : m.status === 'frozen' ? 'warning' : 'danger'}>
                        {t(`memberships.status.${m.status}` as keyof typeof fa)}
                      </Badge>
                      {m.status === 'active' ? (
                        <Button size="sm" variant="secondary" onClick={() => void gymRepo.freezeMembership(m.id).then(loadAll)}>
                          {t('memberships.freeze')}
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => void gymRepo.unfreezeMembership(m.id).then(loadAll)}>
                          {t('memberships.unfreeze')}
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => void gymRepo.extendMembership(m.id, 30).then(loadAll)}>
                        {t('memberships.extend')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'exercises' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={t('exercises.title')}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void gymRepo
                  .createExercise({ name: exName, muscle_group: exMuscle, equipment: exEquip })
                  .then(() => {
                    setExName('');
                    return loadAll();
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}
            >
              <Field label={t('exercises.name')}>
                <Input value={exName} onChange={(e) => setExName(e.target.value)} required />
              </Field>
              <Field label={t('exercises.muscle')}>
                <ChthSelect
                  value={exMuscle}
                  onChange={setExMuscle}
                  options={[
                    { value: 'chest', label: lang === 'fa' ? 'سینه' : 'Chest' },
                    { value: 'upper-back', label: lang === 'fa' ? 'بالای کمر' : 'Upper Back' },
                    { value: 'quadriceps', label: lang === 'fa' ? 'پا' : 'Legs' },
                    { value: 'deltoids', label: lang === 'fa' ? 'سرشانه' : 'Shoulders' },
                    { value: 'biceps', label: lang === 'fa' ? 'جلوبازو' : 'Biceps' },
                    { value: 'abs', label: lang === 'fa' ? 'شکم' : 'Abs' },
                  ]}
                />
              </Field>
              <Field label={t('exercises.equipment')}>
                <Input value={exEquip} onChange={(e) => setExEquip(e.target.value)} />
              </Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <Button variant="primary" type="submit">{t('exercises.add')}</Button>
              </div>
            </form>
            {exercises.length === 0 ? (
              <EmptyState title={t('exercises.empty')} />
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {exercises.map((ex) => (
                  <div key={ex.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBlock: 6, borderBlockEnd: '1px solid var(--chth-border)' }}>
                    <div>
                      <strong>{ex.name}</strong>
                      <div style={{ fontSize: 12, opacity: 0.75 }}>
                        {MUSCLE_LABELS[String(ex.muscle_group)]?.[lang] ?? ex.muscle_group} · {ex.equipment}
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => void gymRepo.deleteExercise(ex.id).then(loadAll)}>
                      {lang === 'fa' ? 'حذف' : 'Delete'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={t('programs.title')}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void gymRepo
                  .createProgram({ title: prgTitle, goal: prgGoal, difficulty: prgDiff, weeks: Number(prgWeeks || 4), is_public: true })
                  .then(() => {
                    setPrgTitle('');
                    return loadAll();
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}
            >
              <Field label={lang === 'fa' ? 'عنوان برنامه' : 'Program title'}>
                <Input value={prgTitle} onChange={(e) => setPrgTitle(e.target.value)} required />
              </Field>
              <Field label={lang === 'fa' ? 'هدف' : 'Goal'}>
                <Input value={prgGoal} onChange={(e) => setPrgGoal(e.target.value)} />
              </Field>
              <Field label={lang === 'fa' ? 'سطح' : 'Level'}>
                <ChthSelect
                  value={prgDiff}
                  onChange={setPrgDiff}
                  options={[
                    { value: 'beginner', label: lang === 'fa' ? 'مبتدی' : 'Beginner' },
                    { value: 'intermediate', label: lang === 'fa' ? 'متوسط' : 'Intermediate' },
                    { value: 'advanced', label: lang === 'fa' ? 'پیشرفته' : 'Advanced' },
                  ]}
                />
              </Field>
              <Field label={lang === 'fa' ? 'تعداد هفته' : 'Weeks'}>
                <Input type="number" min="1" value={prgWeeks} onChange={(e) => setPrgWeeks(e.target.value)} />
              </Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <Button variant="primary" type="submit">{t('programs.add')}</Button>
              </div>
            </form>
            {programs.length === 0 ? (
              <EmptyState title={t('programs.empty')} />
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {programs.map((p) => {
                  const diffLabel =
                    p.difficulty === 'beginner'
                      ? lang === 'fa' ? 'مبتدی' : 'Beginner'
                      : p.difficulty === 'advanced'
                        ? lang === 'fa' ? 'پیشرفته' : 'Advanced'
                        : lang === 'fa' ? 'متوسط' : 'Intermediate';
                  return (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBlock: 6, borderBlockEnd: '1px solid var(--chth-border)' }}>
                      <strong>{p.title}</strong>
                      <Badge tone="neutral">
                        {diffLabel} · {formatNumber(Number(p.weeks || 4), locale)}{lang === 'fa' ? ' هفته' : 'w'}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'coach' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={t('coach.assign_title')}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void gymRepo
                  .assignProgram({ customer_id: coachCust, program_id: coachPrg })
                  .then((r) => {
                    setNotice({ tone: 'success', text: `${t('coach.share_link')}: ${r.share_path}` });
                    return loadAll();
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 14 }}
            >
              <Field label={t('memberships.customer')}>
                <ChthCombobox
                  value={coachCust}
                  onChange={setCoachCust}
                  required
                  options={[
                    { value: '', label: '—' },
                    ...customers.map((c) => ({ value: c.id, label: c.name || c.phone || c.id })),
                  ]}
                />
              </Field>
              <Field label={t('programs.title')}>
                <ChthCombobox
                  value={coachPrg}
                  onChange={setCoachPrg}
                  required
                  options={[
                    { value: '', label: '—' },
                    ...programs.map((p) => ({ value: p.id, label: p.title })),
                  ]}
                />
              </Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <Button variant="primary" type="submit">{t('coach.assign')}</Button>
              </div>
            </form>
            {assignments.length > 0 && (
              <div style={{ display: 'grid', gap: 6 }}>
                {assignments.slice(0, 6).map((a) => (
                  <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 13 }}>
                    <span>{a.customer_name || a.customer_id} — {a.program_title || a.program_id}</span>
                    {a.share_token && <a href={`/gym/shared/${a.share_token}`} dir="ltr">/gym/shared/{a.share_token}</a>}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={t('coach.metrics_title')}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!coachCust) return;
                void gymRepo
                  .recordMetrics({
                    customer_id: coachCust,
                    weight_kg: metricWeight ? Number(metricWeight) : undefined,
                    body_fat_pct: metricFat ? Number(metricFat) : undefined,
                  })
                  .then(() => {
                    setMetricWeight('');
                    setMetricFat('');
                    setNotice({ tone: 'success', text: t('common.save') });
                    return gymRepo.getProgress(coachCust).then(setProgress);
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 14 }}
            >
              <Field label={t('coach.weight')}>
                <Input type="number" step="0.1" value={metricWeight} onChange={(e) => setMetricWeight(e.target.value)} />
              </Field>
              <Field label={t('coach.body_fat')}>
                <Input type="number" step="0.1" value={metricFat} onChange={(e) => setMetricFat(e.target.value)} />
              </Field>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <Button variant="primary" type="submit">{t('common.save')}</Button>
              </div>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!coachCust || !commentBody.trim()) return;
                void gymRepo
                  .addComment({ customer_id: coachCust, body: commentBody })
                  .then(() => {
                    setCommentBody('');
                    setNotice({ tone: 'success', text: t('common.save') });
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
            >
              <Input
                style={{ flex: '1 1 220px' }}
                placeholder={t('coach.comment_placeholder')}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
              />
              <Button variant="secondary" type="submit">{t('coach.comment_title')}</Button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!coachCust) return;
                void gymRepo
                  .addPhoto({ customer_id: coachCust, caption: photoCaption })
                  .then((r) => {
                    setPhotoCaption('');
                    setNotice({ tone: 'success', text: `${t('coach.photos_title')}: ${r.signed_url}` });
                  })
                  .catch((err) => setNotice({ tone: 'danger', text: err.message }));
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <Input
                style={{ flex: '1 1 220px' }}
                placeholder={t('coach.photos_title')}
                value={photoCaption}
                onChange={(e) => setPhotoCaption(e.target.value)}
              />
              <Button variant="secondary" type="submit">{t('coach.upload_photo')}</Button>
            </form>
          </Card>

          {progress && (
            <Card title={t('coach.badges')}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                {progress.badges.map((b) => (
                  <Badge key={b.id} tone={b.earned ? 'positive' : 'neutral'}>
                    {lang === 'fa' ? b.label.fa : b.label.en}
                  </Badge>
                ))}
              </div>
              <GymShareCard metrics={progress.recap} locale={lang} />
            </Card>
          )}
        </div>
      )}

      {tab === 'equipment' && (
        <Card title={t('equipment.title')}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void gymRepo
                .createEquipment({ name: eqName, zone: eqZone })
                .then(() => {
                  setEqName('');
                  return loadAll();
                })
                .catch((err) => setNotice({ tone: 'danger', text: err.message }));
            }}
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 14 }}
          >
            <Field label={t('equipment.name')}>
              <Input value={eqName} onChange={(e) => setEqName(e.target.value)} required />
            </Field>
            <Field label={t('equipment.zone')}>
              <Input value={eqZone} onChange={(e) => setEqZone(e.target.value)} />
            </Field>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <Button variant="primary" type="submit">{t('equipment.add')}</Button>
            </div>
          </form>

          {equipment.length === 0 ? (
            <EmptyState title={t('equipment.empty')} />
          ) : (
            <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
              {equipment.map((eq) => (
                <div key={eq.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBlock: 6, borderBlockEnd: '1px solid var(--chth-border)' }}>
                  <div>
                    <strong>{eq.name}</strong>
                    <div style={{ fontSize: 12, opacity: 0.75 }}>{eq.zone}</div>
                  </div>
                  <Badge tone={eq.status === 'ok' ? 'positive' : eq.status === 'maintenance' ? 'warning' : 'danger'}>
                    {t(`equipment.status.${eq.status}` as keyof typeof fa)}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mntEqId || !mntIssue.trim()) return;
              void gymRepo
                .reportMaintenance({ equipment_id: mntEqId, issue: mntIssue })
                .then(() => {
                  setMntIssue('');
                  return loadAll();
                })
                .catch((err) => setNotice({ tone: 'danger', text: err.message }));
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
          >
            <ChthCombobox
              value={mntEqId}
              onChange={setMntEqId}
              options={[
                { value: '', label: '—' },
                ...equipment.map((eq) => ({ value: eq.id, label: eq.name })),
              ]}
              style={{ minInlineSize: 180 }}
            />
            <Input
              style={{ flex: '1 1 200px' }}
              placeholder={t('equipment.report')}
              value={mntIssue}
              onChange={(e) => setMntIssue(e.target.value)}
            />
            <Button variant="secondary" type="submit">{t('equipment.report')}</Button>
          </form>

          {maintenance.map((log) => (
            <div key={log.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingBlock: 6, borderBlockEnd: '1px solid var(--chth-border)' }}>
              <span>{log.equipment_name || log.equipment_id}: {log.issue}</span>
              {log.status !== 'resolved' ? (
                <Button size="sm" variant="primary" onClick={() => void gymRepo.updateMaintenance(log.id, 'resolved').then(loadAll)}>
                  {t('equipment.resolve')}
                </Button>
              ) : (
                <Badge tone="positive">{t('equipment.resolve')}</Badge>
              )}
            </div>
          ))}
        </Card>
      )}

      {tab === 'settings' && (
        <Card title={t('settings.title')}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void gymRepo
                .saveSettings(settings)
                .then(() => setNotice({ tone: 'success', text: t('settings.saved') }))
                .catch((err) => setNotice({ tone: 'danger', text: err.message }));
            }}
            style={{ display: 'grid', gap: 14, maxWidth: 480 }}
          >
            <Field label={t('settings.capacity')}>
              <Input
                type="number"
                min="1"
                value={settings.max_capacity}
                onChange={(e) => setSettings((s) => ({ ...s, max_capacity: Number(e.target.value || 1) }))}
              />
            </Field>
            <Field label={t('settings.anti_passback')}>
              <Input
                type="number"
                min="0"
                value={settings.anti_passback_minutes}
                onChange={(e) => setSettings((s) => ({ ...s, anti_passback_minutes: Number(e.target.value || 0) }))}
              />
            </Field>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span>{t('settings.nutrition_lite')}</span>
              <Switch
                checked={settings.nutrition_lite_enabled}
                onChange={(v) => setSettings((s) => ({ ...s, nutrition_lite_enabled: v }))}
                label={t('settings.nutrition_lite')}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span>{t('settings.leaderboard')}</span>
              <Switch
                checked={settings.leaderboard_enabled}
                onChange={(v) => setSettings((s) => ({ ...s, leaderboard_enabled: v }))}
                label={t('settings.leaderboard')}
              />
            </div>
            <Button variant="primary" type="submit">{t('settings.save')}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
