import React, { useEffect, useState } from 'react';
import { Button, Card, Input, KitEmptyState, KitSegmented, Notice, Select, useLocale } from '@chth/ui';
import { BookingAgendaTimeline, type BookingTimelineItem } from '@chth/ui/booking';
import type { GymWeeklySlot } from '@chth/ui/gym';
import type { CatalogItem } from '@chth/types';
import { CalendarDays, Plus } from 'lucide-react';
import { formatDisplayDate, formatTime24h } from '../src/jalali.ts';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { serviceRepo } from './repo.ts';

export default function ServiceDeskPanel({ items = [] }: { items?: CatalogItem[] }) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [view, setView] = useState<'day' | 'week'>('day');
  const [appointments, setAppointments] = useState<Record<string, any>[]>([]);
  const [staff, setStaff] = useState<{ id: string; name: string }[]>([]);
  const [walkIn, setWalkIn] = useState({ catalog_item_id: items[0]?.id || '', staff_id: '', customer_name: '', customer_phone: '', time: '10:00' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    void serviceRepo.listAppointments(date).then((r) => setAppointments(r.data ?? [])).catch(() => {});
    void serviceRepo.listStaff().then((r) => setStaff(r.data ?? [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [date]);

  useEffect(() => {
    if (!walkIn.catalog_item_id && items[0]?.id) {
      setWalkIn((p) => ({ ...p, catalog_item_id: items[0]!.id }));
    }
  }, [items]);

  const updateStatus = async (id: string, status: string) => {
    setErr(null);
    try {
      await serviceRepo.patchAppointment(id, { status });
      load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Update failed');
    }
  };

  const handleWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkIn.catalog_item_id || !walkIn.customer_name.trim()) return;
    setErr(null);
    setMsg(null);
    try {
      await serviceRepo.bookAppointment({
        catalog_item_id: walkIn.catalog_item_id,
        staff_id: walkIn.staff_id || null,
        customer_name: walkIn.customer_name.trim(),
        customer_phone: walkIn.customer_phone.trim(),
        start_at: `${date}T${walkIn.time}:00.000Z`,
      });
      setWalkIn((p) => ({ ...p, customer_name: '', customer_phone: '' }));
      setMsg(t['service.booked_success']);
      load();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Walk-in failed');
    }
  };

  const timelineItems: BookingTimelineItem[] = appointments.map((a) => ({
    id: String(a.id),
    customerName: String(a.customer_name || ''),
    customerPhone: a.customer_phone ? String(a.customer_phone) : undefined,
    serviceName: String(a.service_name || a.catalog_item_id || ''),
    staffName: a.staff_name ? String(a.staff_name) : undefined,
    startAt: String(a.start_at),
    endAt: String(a.end_at || a.start_at),
    status: String(a.status || 'confirmed'),
  }));

  const weeklySlots: GymWeeklySlot[] = appointments.map((a) => {
    const dt = new Date(String(a.start_at));
    const dayIndex = Number.isNaN(dt.getTime()) ? 0 : (dt.getUTCDay() + 1) % 7;
    return {
      id: String(a.id),
      dayIndex,
      routineId: String(a.catalog_item_id || a.id),
      title: `${a.customer_name || ''} · ${a.service_name || ''}`.trim(),
      timeLabel: `${formatTime24h(String(a.start_at), 'Asia/Tehran', lang)}`,
      status: a.status === 'completed' ? 'done' : a.status === 'no_show' ? 'missed' : 'scheduled',
    };
  });

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <Notice tone="success">{msg}</Notice>}
      {err && <Notice tone="danger">{err}</Notice>}

      <Card
        title={t['nav.appointments']}
        subtitle={formatDisplayDate(date, lang)}
        action={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <KitSegmented
              locale={locale}
              name="service_desk_view"
              label={t['nav.appointments']}
              value={view}
              options={[
                { value: 'day', label: lang === 'fa' ? 'روزانه' : 'Day' },
                { value: 'week', label: lang === 'fa' ? 'هفتگی' : 'Week' },
              ]}
              onChange={(v) => setView(v === 'week' ? 'week' : 'day')}
            />
            <Input aria-label={lang === 'fa' ? 'تاریخ' : 'Date'} dir="ltr" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ maxInlineSize: 160 }} />
          </div>
        }
      >
        <BookingAgendaTimeline
          items={timelineItems}
          weeklySlots={view === 'week' && weeklySlots.length > 0 ? weeklySlots : undefined}
          locale={lang}
          onStatusChange={(id, next) => void updateStatus(id, next)}
          empty={<KitEmptyState locale={locale} compact title={t['service.no_slots']} text={formatDisplayDate(date, lang)} />}
        />
      </Card>

      <Card title={t['service.walk_in']} action={<CalendarDays width={18} height={18} aria-hidden="true" />}>
        <form onSubmit={(e) => void handleWalkIn(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <Select aria-label={lang === 'fa' ? 'خدمت' : 'Service'} value={walkIn.catalog_item_id} onChange={(e) => setWalkIn({ ...walkIn, catalog_item_id: e.target.value })} style={{ minInlineSize: 160, flex: '1 1 160px' }}>
            {items.map((it) => (
              <option key={it.id} value={it.id}>{it.name}</option>
            ))}
          </Select>
          {staff.length > 0 && (
            <Select aria-label={t['service.any_staff']} value={walkIn.staff_id} onChange={(e) => setWalkIn({ ...walkIn, staff_id: e.target.value })} style={{ minInlineSize: 130, flex: '1 1 130px' }}>
              <option value="">{t['service.any_staff']}</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          )}
          <Input aria-label={lang === 'fa' ? 'نام مشتری' : 'Customer name'} placeholder={lang === 'fa' ? 'نام مشتری' : 'Customer name'} value={walkIn.customer_name} onChange={(e) => setWalkIn({ ...walkIn, customer_name: e.target.value })} required style={{ flex: '1 1 140px' }} />
          <Input aria-label={lang === 'fa' ? 'ساعت' : 'Time'} dir="ltr" placeholder="HH:MM" value={walkIn.time} onChange={(e) => setWalkIn({ ...walkIn, time: e.target.value })} style={{ maxInlineSize: 100 }} />
          <Button variant="primary" type="submit" size="sm" className="ws-touch-btn" icon={<Plus width={14} height={14} aria-hidden="true" />}>{t['service.confirm_booking']}</Button>
        </form>
      </Card>
    </div>
  );
}
