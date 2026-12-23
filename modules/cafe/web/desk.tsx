import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, KitEmptyState, Notice, useLocale } from '@chth/ui';
import { Bell, ChefHat, Printer, Slash } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { formatJalaliDate, toPersianDigits } from '../src/logic.ts';
import { cafeRepo } from './repo.ts';

export default function CafeDeskPanel() {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const digits = (v: string | number) => (lang === 'fa' ? toPersianDigits(v) : String(v));

  const [station, setStation] = useState<'all' | 'bar' | 'kitchen' | 'pastry'>('all');
  const [tickets, setTickets] = useState<Record<string, any>[]>([]);
  const [calls, setCalls] = useState<Record<string, any>[]>([]);
  const [menuItems, setMenuItems] = useState<Record<string, any>[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async (s = station) => {
    const [kdsRes, callsRes, menuRes] = await Promise.all([
      cafeRepo.listKds(s).catch(() => ({ data: [] })),
      cafeRepo.listTableCalls().catch(() => ({ data: [] })),
      cafeRepo.getMenu('main').catch(() => ({ items: [] })),
    ]);
    setTickets(kdsRes.data ?? []);
    setCalls(callsRes.data ?? []);
    setMenuItems(menuRes.items ?? []);
  };

  useEffect(() => {
    void load(station);
  }, [station]);

  const stationLabel = (s: string) => {
    if (s === 'bar') return t.station_bar;
    if (s === 'kitchen') return t.station_kitchen;
    if (s === 'pastry') return t.station_pastry;
    return t.station_all;
  };

  const statusLabel = (s: string) => {
    if (s === 'queued') return t.status_queued;
    if (s === 'preparing') return t.status_preparing;
    if (s === 'ready') return t.status_ready;
    if (s === 'bumped') return t.status_bumped;
    return s;
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {notice && <Notice tone="success">{notice}</Notice>}

      {/* Active Waiter & Bill Calls */}
      {calls.length > 0 && (
        <Card title={lang === 'fa' ? 'درخواست‌های میزها' : 'Active Table Calls'} action={<Bell width={18} height={18} />}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {calls.map((c) => (
              <div
                key={c.id}
                style={{
                  padding: 10,
                  borderRadius: 10,
                  border: '1px solid var(--chth-line)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Badge tone="warning">{c.call_type === 'bill' ? t.request_bill : t.call_waiter}</Badge>
                <strong>{c.table_label || c.table_id}</strong>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void cafeRepo.updateTableCall(c.id, 'resolved').then(() => void load())}
                >
                  {lang === 'fa' ? 'انجام شد' : 'Resolve'}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* KDS Station Tabs & Queue */}
      <Card title={t.kds_queue} action={<ChefHat width={18} height={18} />}>
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['all', 'bar', 'kitchen', 'pastry'] as const).map((s) => (
              <Button key={s} size="sm" variant={station === s ? 'primary' : 'secondary'} onClick={() => setStation(s)}>
                {stationLabel(s)}
              </Button>
            ))}
          </div>

          {tickets.length === 0 ? (
            <KitEmptyState title={t.no_orders} description={lang === 'fa' ? 'همه تیکت‌های این ایستگاه تکمیل شده‌اند.' : 'All tickets for this station are cleared.'} />
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {tickets.map((tk) => (
                <div
                  key={tk.id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: '1px solid var(--chth-line)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'grid', gap: 4 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Badge tone="accent">{stationLabel(String(tk.station))}</Badge>
                      {tk.table_label && <Badge>{lang === 'fa' ? `میز ${digits(tk.table_label)}` : `Table ${tk.table_label}`}</Badge>}
                      <Badge tone={tk.status === 'ready' ? 'positive' : tk.status === 'preparing' ? 'accent' : 'warning'}>
                        {statusLabel(String(tk.status))}
                      </Badge>
                    </div>
                    <div style={{ fontSize: 13 }}>
                      {(() => {
                        try {
                          const list = JSON.parse(String(tk.items_json || '[]')) as { name: string; quantity: number; variants?: string[]; for_person?: string }[];
                          return Array.isArray(list) && list.length
                            ? list.map((it) => {
                                const extras = [
                                  ...(Array.isArray(it.variants) && it.variants.length ? [it.variants.join('، ')] : []),
                                  ...(it.for_person ? [it.for_person] : []),
                                ];
                                return `${digits(it.quantity)}× ${it.name}${extras.length ? ` (${extras.join(' · ')})` : ''}`;
                              }).join(' · ')
                            : String(tk.items_json || '');
                        } catch {
                          return String(tk.items_json || '');
                        }
                      })()}
                    </div>
                    <div style={{ fontSize: 11, opacity: 0.7 }}>{formatJalaliDate(tk.created_at, lang)}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {tk.status === 'queued' && (
                      <Button size="sm" variant="secondary" onClick={() => void cafeRepo.updateKdsStatus(tk.id, 'preparing').then(() => void load())}>
                        {t.start_preparing}
                      </Button>
                    )}
                    {(tk.status === 'queued' || tk.status === 'preparing') && (
                      <Button size="sm" variant="secondary" onClick={() => void cafeRepo.updateKdsStatus(tk.id, 'ready').then(() => void load())}>
                        {t.mark_ready}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        window.open(`/api/modules/cafe/orders/${encodeURIComponent(tk.order_id)}/receipt?lang=${lang}`, '_blank');
                      }}
                    >
                      <Printer width={14} height={14} /> {lang === 'fa' ? 'چاپ فیش' : 'Receipt'}
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => void cafeRepo.updateKdsStatus(tk.id, 'bumped').then(() => void load())}>
                      {t.bump_ticket}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* One-Tap 86 Quick Switcher */}
      <Card title={lang === 'fa' ? 'تغییر سریع وضعیت ۸۶ (اتمام موجودی)' : 'One-Tap 86 Availability'} action={<Slash width={18} height={18} />}>
        {menuItems.length === 0 ? (
          <KitEmptyState title={lang === 'fa' ? 'آیتم منو موجود نیست' : 'No menu items'} />
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {menuItems.map((m) => (
              <Button
                key={m.id}
                size="sm"
                variant={m.is_sold_out ? 'danger' : 'secondary'}
                onClick={() =>
                  void cafeRepo.toggle86(m.id).then((res) => {
                    setNotice(`${m.name}: ${res.is_sold_out ? t.sold_out : t.in_stock}`);
                    void load();
                  })
                }
              >
                {m.name} · {m.is_sold_out ? '86' : 'OK'}
              </Button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
