import React, { useEffect, useState } from 'react';
import { ModuleGate } from '@chth/auth-sdk/react';
import { Badge, Button, Card, Field, Input, Notice, WorkspaceShell, type WorkspaceNavItem } from '@chth/ui';
import type { BusinessSettings, CatalogItem, Order } from '@chth/types';
import { CalendarDays, ChefHat, CheckSquare, Clock, Plus, ShoppingBag } from 'lucide-react';
import { apiJson, offlineStore } from '../../offline.ts';

type DeskTab = 'pos' | 'orders' | 'kds' | 'bookings' | 'tasks' | 'shifts';

export default function DeskSurface({
  settings,
  theme,
  onToggleTheme,
}: {
  settings: BusinessSettings | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<DeskTab>('pos');
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Record<string, any>[]>([]);
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number }[]>([]);
  const [queuedCount, setQueuedCount] = useState(0);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  const refreshData = async () => {
    try {
      const [cat, ord] = await Promise.all([
        apiJson<{ items: CatalogItem[] }>('/api/catalog'),
        apiJson<{ orders: Order[] }>('/api/orders'),
      ]);
      setItems(cat.items ?? []);
      setOrders(ord.orders ?? []);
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
    void apiJson<{ authenticated: boolean }>('/api/auth/session')
      .then((s) => {
        setAuthed(s.authenticated);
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
        <Card title={`${settings?.business_name || 'CHTH'} Daily Desk`} subtitle="Fast POS, order fulfillment & staff shift clock">
          <div style={{ display: 'grid', gap: 16, width: 320 }}>
            {authError && <Notice tone="danger">{authError}</Notice>}
            <form onSubmit={(e) => void loginPassword(e)} style={{ display: 'grid', gap: 10 }}>
              <Field label="Desk password">
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </Field>
              <Button type="submit">Sign in with Desk Password</Button>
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
    { id: 'pos', label: 'Quick POS', icon: Plus },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, badge: orders.filter((o) => o.status === 'open').length },
    { id: 'kds', label: 'Kitchen KDS', icon: ChefHat },
    { id: 'bookings', label: 'Appointments', icon: CalendarDays },
    { id: 'tasks', label: 'Checklist', icon: CheckSquare },
    { id: 'shifts', label: 'Shifts', icon: Clock },
  ];

  return (
    <WorkspaceShell
      kind="Desk"
      businessName={settings?.business_name || 'CHTH Desk'}
      logoUrl={settings?.logo_url}
      nav={nav}
      active={tab}
      onNavigate={(next) => {
        setTab(next);
        if (next === 'kds') {
          void apiJson<{ data: Record<string, any>[] }>('/api/modules/cafe-menu/kds').then((r) => setTickets(r.data ?? [])).catch(() => {});
        }
      }}
      theme={theme}
      onToggleTheme={onToggleTheme}
      offline={offline}
      queuedChanges={queuedCount}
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
        <ModuleGate module="cafe-menu" fallback={<Notice>Enable the cafe-menu module to use KDS kitchen tickets.</Notice>}>
          <Card title="Kitchen Display Queue">
            <div style={{ display: 'grid', gap: 10 }}>
              {tickets.map((t) => (
                <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 10, borderRadius: 8, border: '1px solid var(--chth-line)' }}>
                  <span>{t.station} · {t.items_json}</span>
                  <Button
                    size="sm"
                    onClick={() => void apiJson(`/api/modules/cafe-menu/kds/${t.id}/status`, { method: 'PUT', body: JSON.stringify({ status: 'bumped' }) })}
                  >
                    Bump
                  </Button>
                </div>
              ))}
              {tickets.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No active kitchen tickets.</p>}
            </div>
          </Card>
        </ModuleGate>
      )}

      {tab === 'bookings' && (
        <ModuleGate module="booking" fallback={<Notice>Enable the booking module to view appointments.</Notice>}>
          <Card title="Upcoming Appointments">
            <p style={{ opacity: 0.75, margin: 0 }}>Manage check-ins and slot availability.</p>
          </Card>
        </ModuleGate>
      )}

      {(tab === 'tasks' || tab === 'shifts') && (
        <Card title={tab === 'tasks' ? 'Daily Checklist' : 'Staff Shifts'}>
          <p style={{ opacity: 0.75, margin: 0 }}>Operations ready.</p>
        </Card>
      )}
    </WorkspaceShell>
  );
}
