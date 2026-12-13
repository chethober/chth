import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Input, KitEmptyState, Notice, Select, useLocale } from '@chth/ui';
import type { CatalogItem } from '@chth/types';
import { CalendarDays, CheckCircle2, Plus, UserCheck, XCircle } from 'lucide-react';
import { formatDigits, formatDisplayDate, formatTime24h } from '../src/jalali.ts';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { serviceRepo } from './repo.ts';

export default function ServiceDeskPanel({ items = [] }: { items?: CatalogItem[] }) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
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

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <Notice tone="success">{msg}</Notice>}
      {err && <Notice tone="danger">{err}</Notice>}

      <Card
        title={t['nav.appointments']}
        subtitle={formatDisplayDate(date, lang)}
        action={<Input dir="ltr" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ maxWidth: 160 }} />}
      >
        <div style={{ display: 'grid', gap: 10 }}>
          {appointments.map((a) => (
            <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)' }}>
              <div>
                <strong>{a.customer_name}</strong> · {a.service_name || a.catalog_item_id}
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  <span dir="ltr">{formatTime24h(a.start_at, 'Asia/Tehran', lang)} – {formatTime24h(a.end_at, 'Asia/Tehran', lang)}</span>
                  {a.staff_name ? ` · ${a.staff_name}` : ''}
                  {a.customer_phone ? ` · ${formatDigits(a.customer_phone, lang)}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <Badge tone={a.status === 'confirmed' ? 'accent' : a.status === 'completed' ? 'success' : a.status === 'cancelled' ? 'danger' : 'warning'}>
                  {a.status}
                </Badge>
                {a.status !== 'checked_in' && a.status !== 'completed' && a.status !== 'cancelled' && (
                  <Button size="sm" variant="secondary" onClick={() => void updateStatus(a.id, 'checked_in')}>
                    <UserCheck width={14} height={14} /> {t['service.check_in']}
                  </Button>
                )}
                {a.status !== 'completed' && a.status !== 'cancelled' && (
                  <Button variant="primary" size="sm" onClick={() => void updateStatus(a.id, 'completed')}>
                    <CheckCircle2 width={14} height={14} /> {t['service.complete']}
                  </Button>
                )}
                {a.status !== 'cancelled' && a.status !== 'no_show' && a.status !== 'completed' && (
                  <Button size="sm" variant="ghost" onClick={() => void updateStatus(a.id, 'no_show')}>
                    <XCircle width={14} height={14} /> {t['service.no_show']}
                  </Button>
                )}
              </div>
            </div>
          ))}
          {appointments.length === 0 && (
            <KitEmptyState locale={locale} compact title={t['service.no_slots']} text={formatDisplayDate(date, lang)} />
          )}
        </div>
      </Card>

      <Card title={t['service.walk_in']} action={<CalendarDays width={18} height={18} />}>
        <form onSubmit={(e) => void handleWalkIn(e)} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <Select value={walkIn.catalog_item_id} onChange={(e) => setWalkIn({ ...walkIn, catalog_item_id: e.target.value })} style={{ minWidth: 160, flex: '1 1 160px' }}>
            {items.map((it) => (
              <option key={it.id} value={it.id}>{it.name}</option>
            ))}
          </Select>
          {staff.length > 0 && (
            <Select value={walkIn.staff_id} onChange={(e) => setWalkIn({ ...walkIn, staff_id: e.target.value })} style={{ minWidth: 130, flex: '1 1 130px' }}>
              <option value="">{t['service.any_staff']}</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          )}
          <Input placeholder={lang === 'fa' ? 'نام مشتری' : 'Customer name'} value={walkIn.customer_name} onChange={(e) => setWalkIn({ ...walkIn, customer_name: e.target.value })} required style={{ flex: '1 1 140px' }} />
          <Input dir="ltr" placeholder="HH:MM" value={walkIn.time} onChange={(e) => setWalkIn({ ...walkIn, time: e.target.value })} style={{ maxWidth: 100 }} />
          <Button variant="primary" type="submit" size="sm"><Plus width={14} height={14} /> {t['service.confirm_booking']}</Button>
        </form>
      </Card>
    </div>
  );
}
