import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, KitEmptyState, KitSegmented, Notice, Select, useLocale } from '@chth/ui';
import { BarChart3, Calendar, Clock, DoorOpen, Users } from 'lucide-react';
import {
  SATURDAY_FIRST_WEEKDAYS,
  WEEKDAY_FULL,
  formatDigits,
  formatDisplayDate,
  formatTime24h,
} from '../src/jalali.ts';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { serviceRepo } from './repo.ts';

export default function ServiceAdminPanel() {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const [subTab, setSubTab] = useState<'calendar' | 'schedules' | 'resources' | 'classes' | 'reports'>('calendar');
  const [appointments, setAppointments] = useState<Record<string, any>[]>([]);
  const [schedules, setSchedules] = useState<Record<string, any>[]>([]);
  const [breaks, setBreaks] = useState<Record<string, any>[]>([]);
  const [exceptions, setExceptions] = useState<Record<string, any>[]>([]);
  const [staff, setStaff] = useState<{ id: string; name: string; role: string }[]>([]);
  const [resources, setResources] = useState<{ id: string; name_fa: string; name_en: string; resource_type: string; capacity: number }[]>([]);
  const [series, setSeries] = useState<Record<string, any>[]>([]);
  const [packs, setPacks] = useState<Record<string, any>[]>([]);
  const [reports, setReports] = useState<{ summary: Record<string, number>; by_service: Record<string, any>[] } | null>(null);
  const [selectedAppt, setSelectedAppt] = useState<Record<string, any> | null>(null);
  const [reschedTime, setReschedTime] = useState('');
  const [schedDraft, setSchedDraft] = useState({ staff_id: '', weekday: '6', start_time: '09:00', end_time: '18:00' });
  const [breakDraft, setBreakDraft] = useState({ staff_id: '', weekday: '6', start_time: '13:00', end_time: '14:00' });
  const [excDraft, setExcDraft] = useState({ date_iso: new Date().toISOString().slice(0, 10), reason: '' });
  const [resDraft, setResDraft] = useState({ name_fa: '', name_en: '', resource_type: 'room' });
  const [classDraft, setClassDraft] = useState({ title_fa: '', title_en: '', capacity: '10' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = async () => {
    await Promise.all([
      serviceRepo.listAppointments().then((r) => setAppointments(r.data ?? [])).catch(() => {}),
      serviceRepo.listSchedules().then((r) => setSchedules(r.data ?? [])).catch(() => {}),
      serviceRepo.listBreaks().then((r) => setBreaks(r.data ?? [])).catch(() => {}),
      serviceRepo.listExceptions().then((r) => setExceptions(r.data ?? [])).catch(() => {}),
      serviceRepo.listStaff().then((r) => {
        const list = r.data ?? [];
        setStaff(list);
        if (list[0]?.id) {
          setSchedDraft((s) => (s.staff_id ? s : { ...s, staff_id: list[0]!.id }));
          setBreakDraft((b) => (b.staff_id ? b : { ...b, staff_id: list[0]!.id }));
        }
      }).catch(() => {}),
      serviceRepo.listResources().then((r) => setResources(r.data ?? [])).catch(() => {}),
      serviceRepo.listClassSeries().then((r) => setSeries(r.data ?? [])).catch(() => {}),
      serviceRepo.listPacks().then((r) => setPacks(r.data ?? [])).catch(() => {}),
      serviceRepo.getReports().then((r) => setReports(r)).catch(() => {}),
    ]);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <KitSegmented
        locale={locale}
        name="service_admin_tab"
        label={t.title}
        value={subTab}
        options={[
          { value: 'calendar', label: t['nav.appointments'] },
          { value: 'schedules', label: t['nav.schedule'] },
          { value: 'resources', label: t['service.resources'] },
          { value: 'classes', label: t['service.classes_tab'] },
          { value: 'reports', label: t['service.reports'] },
        ]}
        onChange={(v) => setSubTab(v as typeof subTab)}
      />

      {msg && <Notice tone="success">{msg}</Notice>}
      {err && <Notice tone="danger">{err}</Notice>}

      {subTab === 'calendar' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={t['nav.appointments']} action={<Calendar width={18} height={18} />}>
            <div style={{ display: 'grid', gap: 8 }}>
              {appointments.map((b) => (
                <div
                  key={b.id}
                  onClick={() => {
                    setSelectedAppt(b);
                    setReschedTime(String(b.start_at).slice(0, 16));
                  }}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: 10,
                    borderRadius: 10,
                    border: selectedAppt?.id === b.id ? '2px solid var(--chth-accent, #f59e0b)' : '1px solid var(--chth-line)',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <strong>{b.customer_name}</strong> · {b.service_name || b.catalog_item_id}
                    <div style={{ fontSize: 12, opacity: 0.75 }}>
                      {formatDisplayDate(b.start_at, lang)} · <span dir="ltr">{formatTime24h(b.start_at, 'Asia/Tehran', lang)}</span>
                    </div>
                  </div>
                  <Badge tone={b.status === 'confirmed' ? 'accent' : b.status === 'completed' ? 'success' : 'warning'}>{b.status}</Badge>
                </div>
              ))}
              {appointments.length === 0 && (
                <KitEmptyState locale={locale} compact title={t['service.no_slots']} text={t['nav.appointments']} />
              )}
            </div>
          </Card>

          {selectedAppt && (
            <Card title={`${t['service.reschedule']} · ${selectedAppt.customer_name}`}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <Input dir="ltr" type="datetime-local" value={reschedTime} onChange={(e) => setReschedTime(e.target.value)} style={{ maxWidth: 230 }} />
                <Button variant="primary"
                  size="sm"
                  onClick={() =>
                    void serviceRepo
                      .patchAppointment(selectedAppt.id, { start_at: new Date(reschedTime).toISOString() })
                      .then(() => {
                        setMsg(t['service.booked_success']);
                        void loadAll();
                      })
                      .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Reschedule failed'))
                  }
                >
                  {t['service.reschedule']}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    void serviceRepo
                      .patchAppointment(selectedAppt.id, { status: 'cancelled' })
                      .then(() => {
                        setSelectedAppt(null);
                        void loadAll();
                      })
                  }
                >
                  {t['service.cancel_booking']}
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {subTab === 'schedules' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={t['nav.schedule']} action={<Clock width={18} height={18} />}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void serviceRepo
                  .saveSchedule({ ...schedDraft, weekday: Number(schedDraft.weekday) })
                  .then(() => {
                    setMsg(lang === 'fa' ? 'برنامه ذخیره شد.' : 'Schedule saved.');
                    void loadAll();
                  });
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 12 }}
            >
              <Field label={lang === 'fa' ? 'کارشناس' : 'Staff'}>
                <Select value={schedDraft.staff_id} onChange={(e) => setSchedDraft({ ...schedDraft, staff_id: e.target.value })}>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
              <Field label={lang === 'fa' ? 'روز هفته' : 'Weekday'}>
                <Select value={schedDraft.weekday} onChange={(e) => setSchedDraft({ ...schedDraft, weekday: e.target.value })}>
                  {SATURDAY_FIRST_WEEKDAYS.map((wd) => (
                    <option key={wd} value={String(wd)}>{WEEKDAY_FULL[wd]?.[lang]}</option>
                  ))}
                </Select>
              </Field>
              <Field label={lang === 'fa' ? 'شروع' : 'Start'}>
                <Input dir="ltr" value={schedDraft.start_time} onChange={(e) => setSchedDraft({ ...schedDraft, start_time: e.target.value })} style={{ maxWidth: 100 }} />
              </Field>
              <Field label={lang === 'fa' ? 'پایان' : 'End'}>
                <Input dir="ltr" value={schedDraft.end_time} onChange={(e) => setSchedDraft({ ...schedDraft, end_time: e.target.value })} style={{ maxWidth: 100 }} />
              </Field>
              <Button variant="primary" type="submit" size="sm">{lang === 'fa' ? 'ذخیره' : 'Save'}</Button>
            </form>
            <div style={{ display: 'grid', gap: 6 }}>
              {schedules.map((s) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', paddingBlock: 6, borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
                  <span>{WEEKDAY_FULL[s.weekday]?.[lang]} · {staff.find((x) => x.id === s.staff_id)?.name || s.staff_id}</span>
                  <span dir="ltr">{formatDigits(`${s.start_time} – ${s.end_time}`, lang)}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card title={t['service.breaks']}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void serviceRepo.addBreak({ ...breakDraft, weekday: Number(breakDraft.weekday) }).then(() => loadAll());
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
            >
              <Select value={breakDraft.staff_id} onChange={(e) => setBreakDraft({ ...breakDraft, staff_id: e.target.value })} style={{ maxWidth: 160 }}>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Input dir="ltr" value={breakDraft.start_time} onChange={(e) => setBreakDraft({ ...breakDraft, start_time: e.target.value })} style={{ maxWidth: 90 }} />
              <Input dir="ltr" value={breakDraft.end_time} onChange={(e) => setBreakDraft({ ...breakDraft, end_time: e.target.value })} style={{ maxWidth: 90 }} />
              <Button type="submit" size="sm" variant="secondary">+ {lang === 'fa' ? 'استراحت' : 'Break'}</Button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void serviceRepo.addException({ target_type: 'business', target_id: 'default', is_closed: true, ...excDraft }).then(() => loadAll());
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <Input dir="ltr" type="date" value={excDraft.date_iso} onChange={(e) => setExcDraft({ ...excDraft, date_iso: e.target.value })} style={{ maxWidth: 160 }} />
              <Input placeholder={lang === 'fa' ? 'مناسبت تعطیلی' : 'Holiday reason'} value={excDraft.reason} onChange={(e) => setExcDraft({ ...excDraft, reason: e.target.value })} style={{ flex: '1 1 160px' }} />
              <Button type="submit" size="sm" variant="secondary">+ {lang === 'fa' ? 'تعطیل رسمی' : 'Holiday'}</Button>
            </form>
            {exceptions.length > 0 && (
              <div style={{ marginTop: 10, display: 'grid', gap: 4, fontSize: 12 }}>
                {exceptions.map((ex) => (
                  <div key={ex.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{formatDisplayDate(ex.date_iso, lang)} · {ex.reason}</span>
                    <Button size="sm" variant="ghost" onClick={() => void serviceRepo.deleteException(ex.id).then(() => loadAll())}>×</Button>
                  </div>
                ))}
              </div>
            )}
            {breaks.length > 0 && (
              <div style={{ marginTop: 10, display: 'grid', gap: 4, fontSize: 12 }}>
                {breaks.map((b) => (
                  <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{WEEKDAY_FULL[b.weekday]?.[lang]} · {b.start_time}–{b.end_time}</span>
                    <Button size="sm" variant="ghost" onClick={() => void serviceRepo.deleteBreak(b.id).then(() => loadAll())}>×</Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {subTab === 'resources' && (
        <Card title={t['service.resources']} action={<DoorOpen width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void serviceRepo.createResource(resDraft).then(() => {
                setResDraft({ name_fa: '', name_en: '', resource_type: 'room' });
                void loadAll();
              });
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
          >
            <Input placeholder={lang === 'fa' ? 'نام اتاق یا تجهیز (فارسی)' : 'Resource name (FA)'} value={resDraft.name_fa} onChange={(e) => setResDraft({ ...resDraft, name_fa: e.target.value })} required style={{ flex: '1 1 160px' }} />
            <Input placeholder="English name" value={resDraft.name_en} onChange={(e) => setResDraft({ ...resDraft, name_en: e.target.value })} style={{ flex: '1 1 140px' }} />
            <Select value={resDraft.resource_type} onChange={(e) => setResDraft({ ...resDraft, resource_type: e.target.value })} style={{ maxWidth: 130 }}>
              <option value="room">Room</option>
              <option value="chair">Chair</option>
              <option value="court">Court</option>
            </Select>
            <Button variant="primary" type="submit" size="sm">+ {lang === 'fa' ? 'افزودن' : 'Add'}</Button>
          </form>
          {resources.map((r) => (
            <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', paddingBlock: 6, borderBottom: '1px solid var(--chth-line)' }}>
              <span>{lang === 'fa' ? r.name_fa : r.name_en || r.name_fa}</span>
              <Badge>{r.resource_type}</Badge>
            </div>
          ))}
        </Card>
      )}

      {subTab === 'classes' && (
        <Card title={t['service.classes_tab']} action={<Users width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void serviceRepo.createClassSeries({ ...classDraft, capacity: Number(classDraft.capacity || 10) }).then((r) => {
                void serviceRepo.createClassSession({ series_id: r.id, start_at: new Date(Date.now() + 86_400_000).toISOString() }).then(() => loadAll());
                setClassDraft({ title_fa: '', title_en: '', capacity: '10' });
              });
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
          >
            <Input placeholder={lang === 'fa' ? 'عنوان کلاس' : 'Class title'} value={classDraft.title_fa} onChange={(e) => setClassDraft({ ...classDraft, title_fa: e.target.value })} required style={{ flex: '1 1 160px' }} />
            <Input dir="ltr" type="number" min={1} value={classDraft.capacity} onChange={(e) => setClassDraft({ ...classDraft, capacity: e.target.value })} style={{ maxWidth: 90 }} />
            <Button variant="primary" type="submit" size="sm">+ {t['service.classes_tab']}</Button>
          </form>
          {series.map((s) => (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', paddingBlock: 6, borderBottom: '1px solid var(--chth-line)' }}>
              <span>{lang === 'fa' ? s.title_fa : s.title_en || s.title_fa}</span>
              <Badge tone="accent">{formatDigits(s.capacity, lang)}</Badge>
            </div>
          ))}
          {packs.length > 0 && (
            <div style={{ marginTop: 12, fontSize: 12, opacity: 0.8 }}>
              {packs.length} active session pack(s)
            </div>
          )}
        </Card>
      )}

      {subTab === 'reports' && reports && (
        <Card title={t['service.reports']} action={<BarChart3 width={18} height={18} />}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 12 }}>
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)' }}>
              <div style={{ fontSize: 12, opacity: 0.7 }}>{lang === 'fa' ? 'کل نوبت‌ها' : 'Total'}</div>
              <strong style={{ fontSize: 20 }}>{formatDigits(reports.summary.total || 0, lang)}</strong>
            </div>
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)' }}>
              <div style={{ fontSize: 12, opacity: 0.7 }}>{t['service.complete']}</div>
              <strong style={{ fontSize: 20 }}>{formatDigits(reports.summary.completed || 0, lang)}</strong>
            </div>
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)' }}>
              <div style={{ fontSize: 12, opacity: 0.7 }}>{t['service.no_show']}</div>
              <strong style={{ fontSize: 20 }}>{formatDigits(Math.round((reports.summary.no_show_rate || 0) * 100), lang)}%</strong>
            </div>
          </div>
          {reports.by_service.map((row) => (
            <div key={row.catalog_item_id} style={{ display: 'flex', justifyContent: 'space-between', paddingBlock: 6, borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
              <span>{row.service_name}</span>
              <Badge>{formatDigits(row.count, lang)}</Badge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
