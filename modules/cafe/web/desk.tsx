import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, List, ListItem, Notice, OrderCard, WorkspaceTabs, useLocale } from '@chth/ui';
import { AlertTriangle, Bell, ChefHat, Clock, Printer, Slash } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { toPersianDigits } from '../src/logic.ts';
import { cafeRepo } from './repo.ts';

const LATE_MINUTES = 10;

function elapsedMinutes(createdAt: unknown, nowMs: number): number {
  const ts = typeof createdAt === 'string' || typeof createdAt === 'number' ? Date.parse(String(createdAt)) : NaN;
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, Math.floor((nowMs - ts) / 60_000));
}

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
  const [nowMs, setNowMs] = useState(() => Date.now());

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

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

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

  const formatElapsed = (mins: number) =>
    lang === 'fa' ? `${digits(mins)} دقیقه` : `${mins}m`;

  const columns: Array<{ key: 'queued' | 'preparing' | 'ready'; label: string; items: Record<string, any>[] }> = [
    { key: 'queued', label: t.status_queued, items: tickets.filter((tk) => (tk.status || 'queued') === 'queued') },
    { key: 'preparing', label: t.status_preparing, items: tickets.filter((tk) => tk.status === 'preparing') },
    { key: 'ready', label: t.status_ready, items: tickets.filter((tk) => tk.status === 'ready') },
  ];

  const renderTicket = (tk: Record<string, any>) => {
    const status = String(tk.status || 'queued');
    const mins = elapsedMinutes(tk.created_at, nowMs);
    const isLate = (status === 'queued' || status === 'preparing') && mins >= LATE_MINUTES;
    let linesContent: React.ReactNode;
    try {
      const list = JSON.parse(String(tk.items_json || '[]')) as { name: string; quantity: number; variants?: string[]; for_person?: string }[];
      linesContent = Array.isArray(list) && list.length
        ? list.map((it, idx) => {
            const extras = [
              ...(Array.isArray(it.variants) && it.variants.length ? [it.variants.join('، ')] : []),
              ...(it.for_person ? [it.for_person] : []),
            ];
            return (
              <span key={idx}>{`${digits(it.quantity)}× ${it.name}${extras.length ? ` (${extras.join(' · ')})` : ''}`}</span>
            );
          })
        : <span>{String(tk.items_json || '')}</span>;
    } catch {
      linesContent = <span>{String(tk.items_json || '')}</span>;
    }

    return (
      <OrderCard
        key={tk.id}
        className="ws-kds-ticket"
        status={status}
        late={isLate}
        lateLabel={
          <>
            <AlertTriangle width={13} height={13} aria-hidden="true" />
            <span>{lang === 'fa' ? 'تأخیر' : 'Late'}</span>
          </>
        }
        headerLead={
          <>
            <strong>{tk.table_label ? (lang === 'fa' ? `میز ${digits(tk.table_label)}` : `Table ${tk.table_label}`) : stationLabel(String(tk.station))}</strong>
          </>
        }
        badges={
          <>
            <Badge tone="accent">{stationLabel(String(tk.station))}</Badge>
            <Badge tone={status === 'ready' ? 'positive' : status === 'preparing' ? 'accent' : 'warning'}>
              {statusLabel(status)}
            </Badge>
          </>
        }
        lines={linesContent}
        meta={
          <>
            <Clock width={14} height={14} aria-hidden="true" />
            <span className="tabular">{formatElapsed(mins)}</span>
          </>
        }
        actions={
          <>
            {status === 'queued' && (
              <Button size="sm" variant="secondary" className="ws-touch-btn" onClick={() => void cafeRepo.updateKdsStatus(tk.id, 'preparing').then(() => void load())}>
                {t.start_preparing}
              </Button>
            )}
            {(status === 'queued' || status === 'preparing') && (
              <Button size="sm" variant="secondary" className="ws-touch-btn" onClick={() => void cafeRepo.updateKdsStatus(tk.id, 'ready').then(() => void load())}>
                {t.mark_ready}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="ws-touch-btn"
              icon={<Printer width={14} height={14} aria-hidden="true" />}
              onClick={() => {
                window.open(`/api/modules/cafe/orders/${encodeURIComponent(tk.order_id)}/receipt?lang=${lang}`, '_blank');
              }}
            >
              {lang === 'fa' ? 'چاپ فیش' : 'Receipt'}
            </Button>
            <Button variant="primary" size="sm" className="ws-touch-btn" onClick={() => void cafeRepo.updateKdsStatus(tk.id, 'bumped').then(() => void load())}>
              {t.bump_ticket}
            </Button>
          </>
        }
      />
    );
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {notice && <Notice tone="success">{notice}</Notice>}

      {/* Active Waiter & Bill Calls */}
      {calls.length > 0 && (
        <Card title={lang === 'fa' ? 'درخواست‌های میزها' : 'Active Table Calls'} action={<Bell width={18} height={18} aria-hidden="true" />}>
          <List label={lang === 'fa' ? 'درخواست‌های میزها' : 'Active Table Calls'}>
            {calls.map((c) => (
              <ListItem
                key={c.id}
                title={c.table_label || c.table_id}
                badges={<Badge tone="warning">{c.call_type === 'bill' ? t.request_bill : t.call_waiter}</Badge>}
                actions={
                  <Button
                    size="sm"
                    variant="secondary"
                    className="ws-touch-btn"
                    onClick={() => void cafeRepo.updateTableCall(c.id, 'resolved').then(() => void load())}
                  >
                    {lang === 'fa' ? 'انجام شد' : 'Resolve'}
                  </Button>
                }
              />
            ))}
          </List>
        </Card>
      )}

      {/* KDS Station Tabs & Status Board */}
      <Card title={t.kds_queue} action={<ChefHat width={18} height={18} aria-hidden="true" />}>
        <div style={{ display: 'grid', gap: 14 }}>
          <WorkspaceTabs
            label={lang === 'fa' ? 'ایستگاه آشپزخانه' : 'Kitchen station'}
            value={station}
            onChange={setStation}
            tabs={(['all', 'bar', 'kitchen', 'pastry'] as const).map((s) => ({ id: s, label: stationLabel(s) }))}
          />

          {tickets.length === 0 ? (
            <EmptyState title={t.no_orders} description={lang === 'fa' ? 'همه تیکت‌های این ایستگاه تکمیل شده‌اند.' : 'All tickets for this station are cleared.'} />
          ) : (
            <div className="ws-kds-board" role="region" aria-label={t.kds_queue}>
              {columns.map((col) => (
                <section key={col.key} className="ws-kds-col" data-status={col.key} aria-label={col.label}>
                  <header className="ws-kds-col-head">
                    <span>{col.label}</span>
                    <Badge tone={col.key === 'ready' ? 'positive' : col.key === 'preparing' ? 'accent' : 'warning'}>
                      {digits(col.items.length)}
                    </Badge>
                  </header>
                  {col.items.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--ws-muted)' }}>
                      {lang === 'fa' ? 'تیکتی نیست' : 'No tickets'}
                    </p>
                  ) : (
                    col.items.map(renderTicket)
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* One-Tap 86 Quick Switcher */}
      <Card title={lang === 'fa' ? 'تغییر سریع وضعیت ۸۶ (اتمام موجودی)' : 'One-Tap 86 Availability'} action={<Slash width={18} height={18} aria-hidden="true" />}>
        {menuItems.length === 0 ? (
          <EmptyState title={lang === 'fa' ? 'آیتم منو موجود نیست' : 'No menu items'} />
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {menuItems.map((m) => (
              <Button
                key={m.id}
                size="sm"
                className="ws-touch-btn"
                aria-pressed={Boolean(m.is_sold_out)}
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
