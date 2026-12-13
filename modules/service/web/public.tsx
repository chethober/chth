import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, KitEmptyState, KitSegmented, Notice, Select, useLocale } from '@chth/ui';
import type { CatalogItem } from '@chth/types';
import { Calendar, CheckCircle2, ChevronLeft, ChevronRight, Clock, Download, Users } from 'lucide-react';
import {
  SATURDAY_FIRST_WEEKDAYS,
  WEEKDAY_SHORT,
  buildMonthGrid,
  formatDigits,
  formatDisplayDate,
  formatTime24h,
  parseIsoDate,
  toJalali,
} from '../src/jalali.ts';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { serviceRepo } from './repo.ts';

export default function ServicePublicPanel({
  items,
  currency = 'IRR',
  manageToken,
  onNavigate,
}: {
  items: CatalogItem[];
  currency?: string;
  manageToken?: string;
  onNavigate?: (path: string) => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const calendar: 'persian' | 'gregorian' = lang === 'fa' ? 'persian' : 'gregorian';

  const [mode, setMode] = useState<'appointments' | 'classes'>('appointments');
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() => (items[0]?.id ? [items[0].id] : []));
  const [staffList, setStaffList] = useState<{ id: string; name: string; role: string }[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [timeZone, setTimeZone] = useState('Asia/Tehran');

  const todayIso = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [calCursor, setCalCursor] = useState(() => {
    const p = parseIsoDate(todayIso);
    const j = toJalali(p.gy, p.gm, p.gd);
    return calendar === 'persian' ? { y: j.jy, m: j.jm } : { y: p.gy, m: p.gm };
  });

  useEffect(() => {
    const p = parseIsoDate(selectedDate);
    if (calendar === 'persian') {
      const j = toJalali(p.gy, p.gm, p.gd);
      setCalCursor({ y: j.jy, m: j.jm });
    } else {
      setCalCursor({ y: p.gy, m: p.gm });
    }
  }, [calendar]);

  const [slots, setSlots] = useState<{ start_at: string; end_at: string; available: boolean; staff_ids: string[] }[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [activeHold, setActiveHold] = useState<{ id: string; expires_at: string } | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [bookedResult, setBookedResult] = useState<{ id: string; start_at: string; manage_token: string; manage_url: string; ics_url: string } | null>(null);
  const [waitlistMsg, setWaitlistMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [classSessions, setClassSessions] = useState<Record<string, any>[]>([]);
  const [classEnrollMsg, setClassEnrollMsg] = useState<string | null>(null);

  useEffect(() => {
    if (selectedServiceIds.length === 0 && items[0]?.id) {
      setSelectedServiceIds([items[0].id]);
    }
  }, [items]);

  useEffect(() => {
    void serviceRepo.listStaff().then((r) => setStaffList(r.data ?? [])).catch(() => {});
    void serviceRepo.getSettings().then((r) => setTimeZone(r.data?.time_zone || 'Asia/Tehran')).catch(() => {});
    void serviceRepo.listClassSessions().then((r) => setClassSessions(r.data ?? [])).catch(() => {});
  }, []);

  const loadSlots = () => {
    if (selectedServiceIds.length === 0) return;
    void serviceRepo
      .getAvailability({ serviceIds: selectedServiceIds, date: selectedDate, staffId: selectedStaffId || undefined, tz: timeZone })
      .then((r) => {
        setSlots(r.slots ?? []);
        setSelectedSlot('');
      })
      .catch(() => setSlots([]));
  };

  useEffect(() => {
    loadSlots();
  }, [selectedServiceIds, selectedDate, selectedStaffId, timeZone]);

  if (manageToken) {
    return <SelfServiceManageView token={manageToken} lang={lang} timeZone={timeZone} onBack={() => onNavigate?.('/')} />;
  }

  const toggleService = (id: string) => {
    setSelectedServiceIds((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      return [...prev, id];
    });
  };

  const handleSelectSlot = async (startAt: string) => {
    setErr(null);
    if (activeHold) {
      await serviceRepo.releaseHold(activeHold.id).catch(() => {});
      setActiveHold(null);
    }
    setSelectedSlot(startAt);
    try {
      const h = await serviceRepo.createHold({
        catalog_item_id: selectedServiceIds[0],
        staff_id: selectedStaffId || null,
        start_at: startAt,
      });
      setActiveHold({ id: h.id, expires_at: h.expires_at });
    } catch {
      /* proceed without failing UI if hold already contested */
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !customerName.trim() || selectedServiceIds.length === 0) return;
    setErr(null);
    setSubmitting(true);
    try {
      const res = await serviceRepo.bookAppointment({
        catalog_item_id: selectedServiceIds[0],
        service_ids: selectedServiceIds,
        staff_id: selectedStaffId || null,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        start_at: selectedSlot,
        hold_id: activeHold?.id,
        notes,
      });
      setBookedResult(res);
      setActiveHold(null);
      loadSlots();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) return;
    setErr(null);
    try {
      await serviceRepo.joinWaitlist({
        catalog_item_id: selectedServiceIds[0],
        preferred_date: selectedDate,
        staff_id: selectedStaffId || null,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
      });
      setWaitlistMsg(t['service.waitlist_saved']);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed');
    }
  };

  const stepMonth = (delta: number) => {
    setCalCursor((cur) => {
      let nm = cur.m + delta;
      let ny = cur.y;
      if (nm < 1) {
        nm = 12;
        ny -= 1;
      } else if (nm > 12) {
        nm = 1;
        ny += 1;
      }
      return { y: ny, m: nm };
    });
  };

  const grid = buildMonthGrid(calendar, calCursor.y, calCursor.m);
  const openCount = slots.filter((s) => s.available).length;

  return (
    <Card title={t.title} subtitle={lang === 'fa' ? 'انتخاب خدمت، تقویم شنبه-اول و زمان ۲۴ ساعته' : 'Saturday-first calendar & 24h instant slots'} action={<Calendar width={18} height={18} />}>
      <div style={{ display: 'grid', gap: 16 }}>
        {classSessions.length > 0 && (
          <KitSegmented
            locale={locale}
            name="service_public_mode"
            label={t.title}
            value={mode}
            options={[
              { value: 'appointments', label: t['nav.appointments'] },
              { value: 'classes', label: t['service.classes_tab'] },
            ]}
            onChange={(v) => setMode(v === 'classes' ? 'classes' : 'appointments')}
          />
        )}

        {err && <Notice tone="danger">{err}</Notice>}
        {waitlistMsg && <Notice tone="success">{waitlistMsg}</Notice>}

        {bookedResult && (
          <div style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-success, #10b981)', display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 width={18} height={18} />
              <strong>{t['service.booked_success']}</strong>
              <Badge tone="success">{formatDisplayDate(bookedResult.start_at, lang, timeZone)} · {formatTime24h(bookedResult.start_at, timeZone, lang)}</Badge>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a href={bookedResult.ics_url} className="chth-btn chth-btn--outline chth-btn--sm" style={{ textDecoration: 'none' }}>
                <Download width={14} height={14} /> {t['service.download_ics']}
              </a>
              <button
                type="button"
                className="chth-btn chth-btn--soft chth-btn--accent chth-btn--sm"
                onClick={() => onNavigate?.(`/book/manage/${bookedResult.manage_token}`)}
              >
                {t['service.manage_booking']}
              </button>
            </div>
          </div>
        )}

        {mode === 'appointments' && (
          <div style={{ display: 'grid', gap: 16 }}>
            {/* 1. Service selection (supports multi-service booking) */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{t['service.select_service']}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
                {items.map((svc) => {
                  const active = selectedServiceIds.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      style={{
                        textAlign: 'start',
                        padding: 12,
                        borderRadius: 10,
                        cursor: 'pointer',
                        background: active ? 'var(--chth-product-accent-soft, rgba(245,158,11,0.14))' : 'transparent',
                        border: active ? '2px solid var(--chth-accent, #f59e0b)' : '1px solid var(--chth-line)',
                        color: 'inherit',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong>{svc.name}</strong>
                        <Badge>{formatDigits(svc.duration_minutes || 30, lang)}{lang === 'fa' ? ' دقیقه' : 'm'}</Badge>
                      </div>
                      <span style={{ fontSize: 12, opacity: 0.8 }}>{formatDigits(svc.base_price, lang)} {currency}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Staff filter */}
            {staffList.length > 0 && (
              <Field label={t['service.select_staff']}>
                <Select value={selectedStaffId} onChange={(e) => setSelectedStaffId(e.target.value)} style={{ maxWidth: 320 }}>
                  <option value="">{t['service.any_staff']}</option>
                  {staffList.map((st) => (
                    <option key={st.id} value={st.id}>{st.name} ({st.role})</option>
                  ))}
                </Select>
              </Field>
            )}

            {/* 3. Saturday-first Jalali / Gregorian calendar picker + 24h slots */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, alignItems: 'start' }}>
              <div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Button type="button" size="sm" variant="ghost" onClick={() => stepMonth(-1)} aria-label="Previous month">
                    {lang === 'fa' ? <ChevronRight width={16} height={16} /> : <ChevronLeft width={16} height={16} />}
                  </Button>
                  <strong style={{ fontSize: 14 }}>{lang === 'fa' ? grid.labelFa : grid.labelEn}</strong>
                  <Button type="button" size="sm" variant="ghost" onClick={() => stepMonth(1)} aria-label="Next month">
                    {lang === 'fa' ? <ChevronLeft width={16} height={16} /> : <ChevronRight width={16} height={16} />}
                  </Button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center', fontSize: 11, opacity: 0.75 }}>
                  {SATURDAY_FIRST_WEEKDAYS.map((wd) => (
                    <div key={wd} style={{ paddingBlock: 4, fontWeight: 700 }}>{WEEKDAY_SHORT[wd]?.[lang]}</div>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
                  {grid.cells.map((cell, idx) =>
                    cell.isCurrentMonth ? (
                      <button
                        key={cell.isoDate}
                        type="button"
                        onClick={() => setSelectedDate(cell.isoDate)}
                        style={{
                          paddingBlock: 6,
                          borderRadius: 8,
                          border: selectedDate === cell.isoDate ? '2px solid var(--chth-accent, #f59e0b)' : '1px solid transparent',
                          background: selectedDate === cell.isoDate ? 'var(--chth-accent, #f59e0b)' : 'transparent',
                          color: selectedDate === cell.isoDate ? '#111827' : 'inherit',
                          fontWeight: selectedDate === cell.isoDate ? 700 : 500,
                          fontSize: 13,
                          cursor: 'pointer',
                        }}
                      >
                        {formatDigits(cell.dayNumber, lang)}
                      </button>
                    ) : (
                      <div key={`blank-${idx}`} />
                    ),
                  )}
                </div>
              </div>

              <div style={{ padding: 12, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 14 }}>{t['service.pick_time']}</strong>
                  <Badge tone="accent">{formatDisplayDate(selectedDate, lang, timeZone)}</Badge>
                </div>

                {activeHold && (
                  <Notice tone="info">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Clock width={14} height={14} /> {t['service.hold_banner']}
                    </span>
                  </Notice>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {slots.map((s) => (
                    <Button
                      key={s.start_at}
                      type="button"
                      size="sm"
                      disabled={!s.available}
                      variant={selectedSlot === s.start_at ? 'primary' : 'secondary'}
                      onClick={() => void handleSelectSlot(s.start_at)}
                    >
                      <span dir="ltr">{formatTime24h(s.start_at, timeZone, lang)}</span>
                    </Button>
                  ))}
                </div>

                {openCount === 0 && (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <KitEmptyState locale={locale} compact title={t['service.no_slots']} text={t['service.join_waitlist']} />
                    <form onSubmit={(e) => void handleWaitlist(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Input placeholder={lang === 'fa' ? 'نام شما' : 'Your name'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required style={{ flex: '1 1 130px' }} />
                      <Input dir="ltr" placeholder="0912..." value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required style={{ flex: '1 1 130px' }} />
                      <Button type="submit" size="sm" variant="secondary">{t['service.join_waitlist']}</Button>
                    </form>
                  </div>
                )}

                {selectedSlot && (
                  <form onSubmit={(e) => void handleConfirm(e)} style={{ display: 'grid', gap: 10, paddingTop: 10, borderTop: '1px solid var(--chth-line)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                      <Input placeholder={lang === 'fa' ? 'نام و نام خانوادگی' : 'Full name'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
                      <Input dir="ltr" placeholder={lang === 'fa' ? 'شماره تماس' : 'Phone'} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
                    </div>
                    <Input placeholder={lang === 'fa' ? 'یادداشت (اختیاری)' : 'Notes (optional)'} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    <Button variant="primary" type="submit" loading={submitting}>{t['service.confirm_booking']}</Button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {mode === 'classes' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {classEnrollMsg && <Notice tone="success">{classEnrollMsg}</Notice>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
              <Input placeholder={lang === 'fa' ? 'نام شرکت‌کننده' : 'Participant name'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              <Input dir="ltr" placeholder={lang === 'fa' ? 'شماره تماس' : 'Phone'} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
            </div>
            {classSessions.map((cs) => {
              const spotsLeft = Math.max(0, Number(cs.capacity) - Number(cs.enrolled_count));
              return (
                <div key={cs.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)' }}>
                  <div>
                    <strong>{lang === 'fa' ? cs.title_fa : cs.title_en || cs.title_fa}</strong>
                    <div style={{ fontSize: 12, opacity: 0.75 }}>
                      {formatDisplayDate(cs.start_at, lang, timeZone)} · {formatTime24h(cs.start_at, timeZone, lang)} · <Users width={12} height={12} style={{ display: 'inline' }} /> {formatDigits(spotsLeft, lang)}/{formatDigits(cs.capacity, lang)}
                    </div>
                  </div>
                  <Button variant="primary"
                    size="sm"
                    disabled={spotsLeft === 0 || !customerName.trim()}
                    onClick={() =>
                      void serviceRepo
                        .enrollClassSession(cs.id, { customer_name: customerName, customer_phone: customerPhone })
                        .then(() => {
                          setClassEnrollMsg(t['service.booked_success']);
                          return serviceRepo.listClassSessions().then((r) => setClassSessions(r.data ?? []));
                        })
                        .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Failed'))
                    }
                  >
                    {t['service.enroll_class']}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}

function SelfServiceManageView({
  token,
  lang,
  timeZone,
  onBack,
}: {
  token: string;
  lang: 'fa' | 'en';
  timeZone: string;
  onBack: () => void;
}) {
  const t = lang === 'fa' ? faCopy : enCopy;
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [slots, setSlots] = useState<{ start_at: string; available: boolean }[]>([]);
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    void serviceRepo
      .getManageBooking(token)
      .then((res) => {
        setData(res);
        if (res?.booking?.catalog_item_id) {
          const d = String(res.booking.start_at).slice(0, 10);
          setNewDate(d);
          void serviceRepo.getAvailability({ serviceIds: [res.booking.catalog_item_id], date: d, tz: timeZone }).then((s) => setSlots(s.slots ?? []));
        }
      })
      .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Not found'));
  };

  useEffect(() => {
    load();
  }, [token]);

  return (
    <Card title={t['service.manage_booking']} action={<Button size="sm" variant="ghost" onClick={onBack}>{lang === 'fa' ? 'بازگشت' : 'Back'}</Button>}>
      <div style={{ display: 'grid', gap: 14 }}>
        {msg && <Notice tone="success">{msg}</Notice>}
        {err && <Notice tone="danger">{err}</Notice>}
        {data?.booking && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <strong>{data.booking.service_name}</strong> · {data.booking.customer_name}
                <div style={{ fontSize: 13, opacity: 0.75 }}>
                  {formatDisplayDate(data.booking.start_at, lang, timeZone)} · {formatTime24h(data.booking.start_at, timeZone, lang)}
                </div>
              </div>
              <Badge tone={data.booking.status === 'cancelled' ? 'danger' : 'success'}>{data.booking.status}</Badge>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a href={data.ics_url} className="chth-btn chth-btn--outline chth-btn--sm" style={{ textDecoration: 'none' }}>
                <Download width={14} height={14} /> {t['service.download_ics']}
              </a>
              {data.calendar_links?.google && (
                <a href={data.calendar_links.google} target="_blank" rel="noopener noreferrer" className="chth-btn chth-btn--outline chth-btn--sm" style={{ textDecoration: 'none' }}>
                  Google Calendar
                </a>
              )}
            </div>

            {data.policy?.can_reschedule && (
              <div style={{ paddingTop: 10, borderTop: '1px solid var(--chth-line)', display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Input
                    type="date"
                    value={newDate}
                    onChange={(e) => {
                      const d = e.target.value;
                      setNewDate(d);
                      void serviceRepo.getAvailability({ serviceIds: [data.booking.catalog_item_id], date: d, tz: timeZone }).then((s) => setSlots(s.slots ?? []));
                    }}
                    style={{ maxWidth: 180 }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      void serviceRepo
                        .cancelManage(token, 'Customer cancelled')
                        .then(() => {
                          setMsg(lang === 'fa' ? 'نوبت لغو شد.' : 'Booking cancelled.');
                          load();
                        })
                        .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Cancel failed'))
                    }
                  >
                    {t['service.cancel_booking']}
                  </Button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {slots.filter((s) => s.available).map((s) => (
                    <Button
                      key={s.start_at}
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void serviceRepo
                          .rescheduleManage(token, s.start_at)
                          .then(() => {
                            setMsg(lang === 'fa' ? 'زمان نوبت تغییر یافت.' : 'Booking rescheduled.');
                            load();
                          })
                          .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Reschedule failed'))
                      }
                    >
                      {formatTime24h(s.start_at, timeZone, lang)}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
