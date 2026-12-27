import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  KitEmptyState,
  KitSegmented,
  Notice,
  StorefrontHero,
  formatMoney,
  useLocale,
} from '@chth/ui';
import {
  BookingCalendar,
  BookingConfirmationCard,
  BookingDateStrip,
  BookingManageCard,
  BookingServiceList,
  BookingStaffPicker,
  BookingSummarySheet,
  BookingTimeSlotGrid,
  type BookingServiceItem,
} from '@chth/ui/booking';
import type { CatalogItem } from '@chth/types';
import { Calendar, Clock, Users } from 'lucide-react';
import {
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
  currency = 'IRT',
  businessName,
  tagline,
  logoUrl,
  manageToken,
  sections,
  defaultMode = 'appointments',
  onNavigate,
}: {
  items: CatalogItem[];
  currency?: string;
  businessName?: string;
  tagline?: string;
  logoUrl?: string;
  manageToken?: string;
  sections?: { id: string; enabled: boolean }[];
  defaultMode?: 'appointments' | 'classes';
  onNavigate?: (path: string) => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const calendar: 'persian' | 'gregorian' = lang === 'fa' ? 'persian' : 'gregorian';
  const safeCurrency = currency || 'IRT';

  const sectionEnabled = (id: string) => {
    if (!sections || sections.length === 0) return true;
    const found = sections.find((s) => s.id === id);
    return found ? found.enabled : true;
  };
  const showHero = Boolean(businessName) && sectionEnabled('hero');
  const showBooking = sectionEnabled('booking');
  const showClasses = sectionEnabled('classes');

  const [mode, setMode] = useState<'appointments' | 'classes'>(
    !showBooking && showClasses ? 'classes' : defaultMode,
  );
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
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [bookedResult, setBookedResult] = useState<{
    id: string;
    start_at: string;
    manage_token: string;
    manage_url: string;
    ics_url: string;
  } | null>(null);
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
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        {businessName && (
          <StorefrontHero
            businessName={businessName}
            eyebrow={t['service.manage_booking']}
            tagline={tagline}
            logoUrl={logoUrl}
          />
        )}
        <SelfServiceManageView token={manageToken} lang={lang} timeZone={timeZone} onBack={() => onNavigate?.('/book')} />
      </div>
    );
  }

  const serviceItems: BookingServiceItem[] = items.map((it) => ({
    id: it.id,
    name: it.name,
    description: it.description || undefined,
    durationMinutes: it.duration_minutes || 30,
    basePrice: Number(it.base_price || 0),
    imageUrl: it.image_url || undefined,
  }));

  const selectedServices = serviceItems.filter((s) => selectedServiceIds.includes(s.id));
  const selectedTotal = selectedServices.reduce((sum, s) => sum + s.basePrice, 0);
  const selectedStaffName = staffList.find((s) => s.id === selectedStaffId)?.name;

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
      setSummaryOpen(false);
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

  const slotItems = slots.map((s) => ({
    startAt: s.start_at,
    endAt: s.end_at,
    available: s.available,
    held: Boolean(activeHold && selectedSlot === s.start_at),
  }));

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {showHero && (
        <StorefrontHero
          businessName={businessName!}
          eyebrow={t.title}
          tagline={tagline || (lang === 'fa' ? 'انتخاب خدمت، متخصص و زمان ۲۴ ساعته در تقویم جلالی' : 'Pick a service, specialist, and 24-hour slot')}
          logoUrl={logoUrl}
        />
      )}

      {(showBooking || showClasses) && (
      <section className="sf-band sf-band--warm">
        <div className="sf-section-head">
          <div className="sf-section-title-group">
            <span className="sf-section-eyebrow">{lang === 'fa' ? 'تقویم شنبه-اول · زمان ۲۴ ساعته' : 'Saturday-first · 24h instant slots'}</span>
            <h2>{t.title}</h2>
          </div>
          <Calendar width={18} height={18} aria-hidden="true" />
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          {showBooking && showClasses && classSessions.length > 0 && (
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
            <BookingConfirmationCard
              booking={{
                id: bookedResult.id,
                startAt: bookedResult.start_at,
                serviceName: selectedServices.map((s) => s.name).join('، '),
                staffName: selectedStaffName,
                icsUrl: bookedResult.ics_url,
                manageToken: bookedResult.manage_token,
              }}
              timeZone={timeZone}
              locale={lang}
              onManage={(tok) => onNavigate?.(`/book/manage/${tok}`)}
            />
          )}

          {showBooking && mode === 'appointments' && (
            <div style={{ display: 'grid', gap: 18 }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>{t['service.select_service']}</strong>
                {serviceItems.length === 0 ? (
                  <KitEmptyState locale={locale} compact title={t.title} text={lang === 'fa' ? 'هنوز خدمتی ثبت نشده است.' : 'No bookable services yet.'} />
                ) : (
                  <BookingServiceList
                    services={serviceItems}
                    selectedIds={selectedServiceIds}
                    currency={safeCurrency}
                    locale={lang}
                    onToggle={toggleService}
                  />
                )}
              </div>

              {staffList.length > 0 && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{t['service.select_staff']}</strong>
                  <BookingStaffPicker
                    staff={staffList}
                    selectedId={selectedStaffId}
                    anyLabel={t['service.any_staff']}
                    locale={lang}
                    onSelect={setSelectedStaffId}
                  />
                </div>
              )}

              <div style={{ display: 'grid', gap: 12 }}>
                <BookingDateStrip
                  startIso={todayIso}
                  selectedIso={selectedDate}
                  count={14}
                  locale={lang}
                  onSelect={setSelectedDate}
                />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, alignItems: 'start' }}>
                  <BookingCalendar
                    year={calCursor.y}
                    month={calCursor.m}
                    selectedIso={selectedDate}
                    locale={lang}
                    onPrevMonth={() => stepMonth(-1)}
                    onNextMonth={() => stepMonth(1)}
                    onSelect={setSelectedDate}
                  />

                  <div className="sf-section">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14 }}>{t['service.pick_time']}</strong>
                      <Badge tone="accent">{formatDisplayDate(selectedDate, lang, timeZone)}</Badge>
                    </div>

                    {activeHold && (
                      <Notice tone="info">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Clock width={14} height={14} aria-hidden="true" /> {t['service.hold_banner']}
                        </span>
                      </Notice>
                    )}

                    <BookingTimeSlotGrid
                      slots={slotItems}
                      selectedStartAt={selectedSlot}
                      timeZone={timeZone}
                      locale={lang}
                      onSelect={(startAt) => void handleSelectSlot(startAt)}
                      empty={
                        <div style={{ display: 'grid', gap: 10 }}>
                          <KitEmptyState locale={locale} compact title={t['service.no_slots']} text={t['service.join_waitlist']} />
                          <form onSubmit={(e) => void handleWaitlist(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <Input aria-label={lang === 'fa' ? 'نام شما' : 'Your name'} autoComplete="name" placeholder={lang === 'fa' ? 'نام شما' : 'Your name'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required style={{ flex: '1 1 130px' }} />
                            <Input aria-label={lang === 'fa' ? 'شماره تماس' : 'Phone'} dir="ltr" type="tel" inputMode="tel" autoComplete="tel" placeholder="0912…" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required style={{ flex: '1 1 130px' }} />
                            <Button type="submit" size="sm" variant="secondary">{t['service.join_waitlist']}</Button>
                          </form>
                        </div>
                      }
                    />

                    {selectedSlot && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingBlockStart: 10, borderBlockStart: '1px dashed var(--sf-ink-border)' }}>
                        <strong style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>
                          {formatMoney(selectedTotal, { currency: safeCurrency, locale })}
                        </strong>
                        <Button variant="primary" size="sm" onClick={() => setSummaryOpen(true)}>
                          {t['service.confirm_booking']}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {showClasses && mode === 'classes' && (
            <div style={{ display: 'grid', gap: 12 }}>
              {classEnrollMsg && <Notice tone="success">{classEnrollMsg}</Notice>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                <Input aria-label={lang === 'fa' ? 'نام شرکت‌کننده' : 'Participant name'} autoComplete="name" placeholder={lang === 'fa' ? 'نام شرکت‌کننده' : 'Participant name'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                <Input aria-label={lang === 'fa' ? 'شماره تماس' : 'Phone'} dir="ltr" type="tel" inputMode="tel" autoComplete="tel" placeholder={lang === 'fa' ? 'شماره تماس' : 'Phone'} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>
              {classSessions.map((cs) => {
                const spotsLeft = Math.max(0, Number(cs.capacity) - Number(cs.enrolled_count));
                return (
                  <div key={cs.id} className="sf-review-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <strong>{lang === 'fa' ? cs.title_fa : cs.title_en || cs.title_fa}</strong>
                      <div style={{ fontSize: 12, color: 'var(--sf-muted)' }}>
                        {formatDisplayDate(cs.start_at, lang, timeZone)} · {formatTime24h(cs.start_at, timeZone, lang)} ·{' '}
                        <Users width={12} height={12} style={{ display: 'inline' }} aria-hidden="true" /> {formatDigits(spotsLeft, lang)}/{formatDigits(cs.capacity, lang)}
                      </div>
                    </div>
                    <Button
                      variant="primary"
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
      </section>
      )}

      <BookingSummarySheet
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        services={selectedServices}
        staffName={selectedStaffName}
        startAt={selectedSlot}
        totalAmount={selectedTotal}
        currency={safeCurrency}
        timeZone={timeZone}
        locale={lang}
        holdMessage={activeHold ? t['service.hold_banner'] : undefined}
      >
        <form onSubmit={(e) => void handleConfirm(e)} style={{ display: 'grid', gap: 10 }}>
          <Field label={lang === 'fa' ? 'نام و نام خانوادگی' : 'Full name'}>
            <Input autoComplete="name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
          </Field>
          <Field label={lang === 'fa' ? 'شماره تماس' : 'Phone'}>
            <Input dir="ltr" type="tel" inputMode="tel" autoComplete="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
          </Field>
          <Field label={lang === 'fa' ? 'یادداشت (اختیاری)' : 'Notes (optional)'}>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Button variant="primary" type="submit" loading={submitting}>
            {t['service.confirm_booking']}
          </Button>
        </form>
      </BookingSummarySheet>
    </div>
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
          void serviceRepo
            .getAvailability({ serviceIds: [res.booking.catalog_item_id], date: d, tz: timeZone })
            .then((s) => setSlots(s.slots ?? []));
        }
      })
      .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Not found'));
  };

  useEffect(() => {
    load();
  }, [token]);

  return (
    <Card title={t['service.manage_booking']}>
      {data?.booking ? (
        <BookingManageCard
          booking={{
            serviceName: data.booking.service_name,
            customerName: data.booking.customer_name,
            startAt: data.booking.start_at,
            status: data.booking.status,
            icsUrl: data.ics_url,
            googleCalendarUrl: data.calendar_links?.google,
            canReschedule: Boolean(data.policy?.can_reschedule),
          }}
          timeZone={timeZone}
          locale={lang}
          newDate={newDate}
          slots={slots.map((s) => ({ startAt: s.start_at, available: s.available }))}
          onDateChange={(d) => {
            setNewDate(d);
            void serviceRepo
              .getAvailability({ serviceIds: [data.booking.catalog_item_id], date: d, tz: timeZone })
              .then((s) => setSlots(s.slots ?? []));
          }}
          onReschedule={(startAt) =>
            void serviceRepo
              .rescheduleManage(token, startAt)
              .then(() => {
                setMsg(lang === 'fa' ? 'زمان نوبت تغییر یافت.' : 'Booking rescheduled.');
                load();
              })
              .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Reschedule failed'))
          }
          onCancel={() =>
            void serviceRepo
              .cancelManage(token, 'Customer cancelled')
              .then(() => {
                setMsg(lang === 'fa' ? 'نوبت لغو شد.' : 'Booking cancelled.');
                load();
              })
              .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Cancel failed'))
          }
          onBack={onBack}
          feedback={
            <>
              {msg && <Notice tone="success">{msg}</Notice>}
              {err && <Notice tone="danger">{err}</Notice>}
            </>
          }
        />
      ) : err ? (
        <Notice tone="danger">{err}</Notice>
      ) : (
        <Notice>{lang === 'fa' ? 'در حال بارگذاری...' : 'Loading...'}</Notice>
      )}
    </Card>
  );
}
