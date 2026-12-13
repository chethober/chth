import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Notice, WorkspaceShell, type WorkspaceNavItem, useLocale } from '@chth/ui';
import type { BusinessSettings, CatalogItem, Order } from '@chth/types';
import { CalendarDays, ChefHat, CheckSquare, Clock, Dumbbell, Inbox, PackageCheck, Plus, ShoppingBag } from 'lucide-react';
import { apiJson, offlineStore } from '../../offline.ts';
import { BRANDING_COPY, formatJalaliDate, resolveBrandingLang } from '../../branding/i18n.ts';
import { brandingRepo, type BrandingInboxItem } from '../../branding/repo.ts';

type DeskTab = 'pos' | 'orders' | 'kds' | 'book' | 'store' | 'gym' | 'inbox' | 'tasks' | 'shifts';

export default function DeskSurface({
  settings,
  theme,
  onToggleTheme,
}: {
  settings: BusinessSettings | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  const { locale, setLocale } = useLocale();
  const lang = resolveBrandingLang(locale);
  const bt = BRANDING_COPY[lang];
  const [authed, setAuthed] = useState(false);
  const [permissions, setPermissions] = useState<string[]>(['*']);
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<DeskTab>('pos');
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Record<string, any>[]>([]);
  const [appointments, setAppointments] = useState<Record<string, any>[]>([]);
  const [shipments, setShipments] = useState<Record<string, any>[]>([]);
  const [inboxItems, setInboxItems] = useState<BrandingInboxItem[]>([]);
  const [unreadInbox, setUnreadInbox] = useState(0);
  const [trackingInput, setTrackingInput] = useState<Record<string, string>>({});
  const [checkinId, setCheckinId] = useState('');
  const [checkinMsg, setCheckinMsg] = useState<string | null>(null);
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number }[]>([]);
  const [queuedCount, setQueuedCount] = useState(0);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  const hasPerm = (p: string) =>
    permissions.includes('*') || permissions.includes('daily:*') || permissions.includes(p) || permissions.length === 0;

  const refreshData = async () => {
    try {
      const [cat, ord, unread] = await Promise.all([
        apiJson<{ items: CatalogItem[] }>('/api/catalog'),
        apiJson<{ orders: Order[] }>('/api/orders'),
        brandingRepo.fetchUnreadCount().catch(() => ({ unread: 0 })),
      ]);
      setItems(cat.items ?? []);
      setOrders(ord.orders ?? []);
      setUnreadInbox(Number(unread?.unread || 0));
      await offlineStore.writeSnapshot({ items: cat.items, orders: ord.orders });
    } catch {
      const snap = await offlineStore.readSnapshot<{ items?: CatalogItem[]; orders?: Order[] }>();
      if (snap) {
        setItems(snap.items ?? []);
        setOrders(snap.orders ?? []);
      }
    }
    const q = await offlineStore.queued();
    setQueuedCount(q.length);
  };

  useEffect(() => {
    void apiJson<{ authenticated: boolean; permissions?: string[] }>('/api/auth/session')
      .then((s) => {
        setAuthed(s.authenticated);
        if (Array.isArray(s.permissions)) setPermissions(s.permissions);
        if (s.authenticated) void refreshData();
      })
      .catch(() => {});

    const onOnline = () => {
      setOffline(false);
      void flushOutbox();
    };
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const flushOutbox = async () => {
    const entries = await offlineStore.queued();
    for (const entry of entries) {
      try {
        await apiJson(entry.url, { method: entry.method, body: entry.body });
        if (entry.seq !== undefined) await offlineStore.remove(entry.seq);
      } catch {
        break;
      }
    }
    setQueuedCount((await offlineStore.queued()).length);
  };

  const loginPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await apiJson('/api/auth/login', { method: 'POST', body: JSON.stringify({ password, workspace: 'desk' }) });
      setAuthed(true);
      await refreshData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const loginPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await apiJson('/api/auth/pin', { method: 'POST', body: JSON.stringify({ pin }) });
      setAuthed(true);
      await refreshData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'PIN login failed');
    }
  };

  const submitPosOrder = async () => {
    if (!cart.length) return;
    const payload = JSON.stringify({
      id: `ord_${crypto.randomUUID()}`,
      order_type: 'pos_sale',
      payment_method: 'card',
      items: cart.map((c) => ({ catalog_item_id: c.item.id, quantity: c.quantity })),
    });
    try {
      await apiJson('/api/orders', { method: 'POST', body: payload });
      setCart([]);
      await refreshData();
    } catch {
      await offlineStore.queue({ url: '/api/orders', method: 'POST', body: payload, surface: 'desk', queuedAt: new Date().toISOString() });
      setCart([]);
      setQueuedCount((await offlineStore.queued()).length);
    }
  };

  if (!authed) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <Card title={`${settings?.business_name || 'CHTH'} Daily`} subtitle="Team operations, POS, KDS, bookings & fulfillment">
          <div style={{ display: 'grid', gap: 14, width: 320 }}>
            {authError && <Notice tone="danger">{authError}</Notice>}
            <Button
              type="button"
              onClick={() => {
                window.location.href = `/api/auth/chth/start?next=${encodeURIComponent(window.location.pathname)}`;
              }}
            >
              Sign in with CHTH ID
            </Button>
            <form onSubmit={(e) => void loginPassword(e)} style={{ display: 'grid', gap: 10 }}>
              <Field label="Or Daily Password">
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </Field>
              <Button type="submit" variant="ghost">Sign in with Password</Button>
            </form>
            <form onSubmit={(e) => void loginPin(e)} style={{ display: 'grid', gap: 10 }}>
              <Field label="Or Staff Quick PIN">
                <Input type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="4-digit PIN" />
              </Field>
              <Button type="submit" variant="secondary">Clock / Switch via PIN</Button>
            </form>
          </div>
        </Card>
      </div>
    );
  }

  const nav: WorkspaceNavItem<DeskTab>[] = [
    ...(hasPerm('orders') ? [{ id: 'pos' as const, label: 'Quick POS', icon: Plus }] : []),
    ...(hasPerm('orders') ? [{ id: 'orders' as const, label: 'Orders', icon: ShoppingBag, badge: orders.filter((o) => o.status === 'open').length }] : []),
    ...(hasPerm('cafe') ? [{ id: 'kds' as const, label: 'Kitchen KDS', icon: ChefHat }] : []),
    ...(hasPerm('book') ? [{ id: 'book' as const, label: 'Bookings', icon: CalendarDays }] : []),
    ...(hasPerm('store') ? [{ id: 'store' as const, label: 'Fulfillment', icon: PackageCheck }] : []),
    ...(hasPerm('gym') ? [{ id: 'gym' as const, label: 'Gym Check-in', icon: Dumbbell }] : []),
    ...(hasPerm('branding.inbox.read') ? [{ id: 'inbox' as const, label: bt.deskInboxTab, icon: Inbox, badge: unreadInbox }] : []),
    { id: 'tasks', label: 'Checklist', icon: CheckSquare },
    { id: 'shifts', label: 'Shifts', icon: Clock },
  ];

  return (
    <WorkspaceShell
      kind="Daily"
      businessName={settings?.business_name || 'CHTH Daily'}
      logoUrl={settings?.logo_url}
      nav={nav}
      active={tab}
      onNavigate={(next) => {
        setTab(next);
        if (next === 'kds') {
          void apiJson<{ data: Record<string, any>[] }>('/api/modules/cafe/kds').then((r) => setTickets(r.data ?? [])).catch(() => {});
        } else if (next === 'book') {
          void apiJson<{ data: Record<string, any>[] }>('/api/modules/book/appointments').then((r) => setAppointments(r.data ?? [])).catch(() => {});
        } else if (next === 'store') {
          void apiJson<{ data: Record<string, any>[] }>('/api/modules/store/shipments').then((r) => setShipments(r.data ?? [])).catch(() => {});
        } else if (next === 'inbox') {
          void brandingRepo.fetchInbox({ status: 'new' }).then((r) => setInboxItems(r.data ?? [])).catch(() => {});
        }
      }}
      theme={theme}
      onToggleTheme={onToggleTheme}
      offline={offline}
      queuedChanges={queuedCount}
      topBanner={
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <Button size="sm" variant="secondary" onClick={() => setLocale(locale === 'fa' ? 'en' : 'fa')}>
            {locale === 'fa' ? 'EN' : 'فا'}
          </Button>
        </div>
      }
      onSignOut={() => void apiJson('/api/auth/logout', { method: 'POST' }).then(() => setAuthed(false))}
    >
      {tab === 'pos' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
            {items.map((item) => (
              <Card key={item.id} title={item.name} subtitle={`${item.base_price.toFixed(2)} ${settings?.currency || 'USD'}`}>
                <Button size="sm" onClick={() => setCart((p) => [...p, { item, quantity: 1 }])}>Add</Button>
              </Card>
            ))}
          </div>
          <Card title="Current Ticket" subtitle={`${cart.length} line(s)`}>
            <div style={{ display: 'grid', gap: 8 }}>
              {cart.map((c, idx) => (
                <div key={`${c.item.id}-${idx}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>{c.quantity}× {c.item.name}</span>
                  <span>{(c.quantity * c.item.base_price).toFixed(2)}</span>
                </div>
              ))}
              <Button disabled={!cart.length} onClick={() => void submitPosOrder()}>Charge &amp; Complete</Button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'orders' && (
        <Card title="Recent Orders">
          <div style={{ display: 'grid', gap: 8 }}>
            {orders.map((o) => (
              <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--chth-line)' }}>
                <div>
                  <strong>{o.order_number}</strong> · {o.customer_name} <Badge>{o.order_type}</Badge>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span>{o.total_amount.toFixed(2)}</span>
                  <Badge tone={o.status === 'fulfilled' ? 'success' : 'warning'}>{o.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'kds' && (
        <Card title="Kitchen Display Queue">
          <div style={{ display: 'grid', gap: 10 }}>
            {tickets.map((t) => (
              <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 8, border: '1px solid var(--chth-line)' }}>
                <span><strong>{t.station}</strong> · {t.items_json} <Badge>{t.status}</Badge></span>
                <Button
                  size="sm"
                  onClick={() => void apiJson(`/api/modules/cafe/kds/${t.id}/status`, { method: 'PUT', body: JSON.stringify({ status: 'bumped' }) })
                    .then(() => setTickets((prev) => prev.filter((x) => x.id !== t.id)))}
                >
                  Bump
                </Button>
              </div>
            ))}
            {tickets.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No active kitchen tickets.</p>}
          </div>
        </Card>
      )}

      {tab === 'book' && (
        <Card title="Today's Appointments & Check-ins" subtitle="Staff timeline board">
          <div style={{ display: 'grid', gap: 8 }}>
            {appointments.map((a) => (
              <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 8, border: '1px solid var(--chth-line)' }}>
                <div>
                  <strong>{a.customer_name}</strong> · {new Date(a.start_at).toLocaleString()}
                  <div style={{ fontSize: 12, opacity: 0.75 }}>{a.customer_phone || 'No phone'} · Party of {a.party_size || 1}</div>
                </div>
                <Badge tone={a.status === 'confirmed' ? 'success' : 'accent'}>{a.status}</Badge>
              </div>
            ))}
            {appointments.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No appointments scheduled yet.</p>}
          </div>
        </Card>
      )}

      {tab === 'store' && (
        <Card title="Store Fulfillment Pick-Pack Queue" subtitle="Pack orders, enter tracking & mark shipped">
          <div style={{ display: 'grid', gap: 10 }}>
            {shipments.map((s) => (
              <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: 10, borderRadius: 8, border: '1px solid var(--chth-line)', flexWrap: 'wrap' }}>
                <div>
                  <strong>Order {String(s.order_id).slice(0, 10)}</strong> · <Badge tone={s.status === 'shipped' ? 'success' : 'warning'}>{s.status}</Badge>
                  {s.tracking_code && <div style={{ fontSize: 12, opacity: 0.75 }}>Tracking: {s.tracking_code}</div>}
                </div>
                {s.status !== 'shipped' && (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Input
                      placeholder="Tracking #"
                      value={trackingInput[s.id] || ''}
                      onChange={(e) => setTrackingInput((p) => ({ ...p, [s.id]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      onClick={() =>
                        void apiJson(`/api/modules/store/shipments/${s.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ status: 'shipped', tracking_code: trackingInput[s.id] || '' }),
                        }).then(() => setShipments((prev) => prev.map((x) => (x.id === s.id ? { ...x, status: 'shipped', tracking_code: trackingInput[s.id] } : x))))
                      }
                    >
                      Mark Shipped
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {shipments.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No pending shipments.</p>}
          </div>
        </Card>
      )}

      {tab === 'gym' && (
        <Card title="Member Check-in" subtitle="Fast desk check-in via customer ID or QR">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apiJson('/api/modules/gym/checkins', { method: 'POST', body: JSON.stringify({ customer_id: checkinId }) })
                .then(() => { setCheckinMsg(`Checked in ${checkinId}`); setCheckinId(''); })
                .catch(() => setCheckinMsg('Check-in failed'));
            }}
            style={{ display: 'flex', gap: 8, maxWidth: 420 }}
          >
            <Input placeholder="Customer ID" value={checkinId} onChange={(e) => setCheckinId(e.target.value)} required />
            <Button type="submit">Check In</Button>
          </form>
          {checkinMsg && <div style={{ marginTop: 10 }}><Notice tone="success">{checkinMsg}</Notice></div>}
        </Card>
      )}

      {tab === 'inbox' && (
        <Card title={bt.deskInboxTab}>
          <div style={{ display: 'grid', gap: 10 }}>
            {inboxItems.map((item) => (
              <div key={item.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--chth-line)', display: 'grid', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{item.sender_name || item.company_name || item.kind}</strong>
                  <Badge tone="warning">{item.subtype || item.kind}</Badge>
                </div>
                <p style={{ margin: 0, fontSize: 13 }}>{item.message}</p>
                <span style={{ fontSize: 11, opacity: 0.7 }}>{formatJalaliDate(item.created_at, lang)}</span>
              </div>
            ))}
            {inboxItems.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>{bt.noMessages}</p>}
          </div>
        </Card>
      )}

      {(tab === 'tasks' || tab === 'shifts') && (
        <Card title={tab === 'tasks' ? 'Daily Checklist' : 'Staff Shifts'}>
          <p style={{ opacity: 0.75, margin: 0 }}>Operations ready.</p>
        </Card>
      )}
    </WorkspaceShell>
  );
}
