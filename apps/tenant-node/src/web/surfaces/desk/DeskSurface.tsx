import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Notice,
  Select,
  Stepper,
  WorkspaceShell,
  type WorkspaceNavItem,
  formatDisplayDate,
  formatMoney,
  formatNumber,
  formatTime24h,
  useLocale,
  useUiTranslator,
} from '@chth/ui';
import type { BusinessSettings, CatalogCategory, CatalogItem, Customer, Order, OrderStatus, OrderType, StaffMember } from '@chth/types';
import { CalendarDays, ChefHat, CheckSquare, Clock, Dumbbell, Inbox, PackageCheck, Plus, Printer, ShoppingBag, Trash2 } from 'lucide-react';
import { apiJson, currentSurface, offlineStore } from '../../offline.ts';
import { parseCafeModuleConfig, parseEnabledModules } from '../../cafeConfig.ts';
import { BRANDING_COPY, formatJalaliDate, resolveBrandingLang } from '../../branding/i18n.ts';
import { brandingRepo, type BrandingInboxItem } from '../../branding/repo.ts';
import { DeskChecklistSection } from './sections/DeskChecklistSection.tsx';
import { DeskShiftsSection } from './sections/DeskShiftsSection.tsx';

const CafeDeskPanel = lazy(() => import('@chth/module-cafe/web/desk'));
const ServiceDeskPanel = lazy(() => import('@chth/module-service/web/desk'));
const StoreDeskPanel = lazy(() => import('@chth/module-store/web/desk'));

type DeskTab = 'pos' | 'orders' | 'kds' | 'book' | 'store' | 'gym' | 'inbox' | 'tasks' | 'shifts';

interface OrderLine {
  id: string;
  order_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  item_total: number;
}

export default function DeskSurface({
  settings,
  theme,
  onToggleTheme,
}: {
  settings: BusinessSettings | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  const { locale } = useLocale();
  const tr = useUiTranslator();
  const lang = resolveBrandingLang(locale);
  const bt = BRANDING_COPY[lang];
  const displayLang: 'fa' | 'en' = locale === 'fa' ? 'fa' : 'en';

  const [authed, setAuthed] = useState(false);
  const [permissions, setPermissions] = useState<string[]>(['*']);
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<DeskTab>('pos');

  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderLine[]>([]);
  const [inboxItems, setInboxItems] = useState<BrandingInboxItem[]>([]);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'new' | 'in_progress' | 'resolved'>('new');
  const [unreadInbox, setUnreadInbox] = useState(0);
  const [checkinId, setCheckinId] = useState('');
  const [checkinMsg, setCheckinMsg] = useState<string | null>(null);

  // Quick POS state
  const [posSearch, setPosSearch] = useState('');
  const [posCategory, setPosCategory] = useState('');
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number }[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('pos_sale');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash'>('card');
  const [guestNote, setGuestNote] = useState('');
  const [posBusy, setPosBusy] = useState(false);
  const [posNotice, setPosNotice] = useState<{ tone: 'success' | 'warning' | 'danger'; text: string; orderId?: string } | null>(null);

  // Orders filter state
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [orderError, setOrderError] = useState<string | null>(null);

  const [queuedCount, setQueuedCount] = useState(0);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  const hasPerm = (p: string) =>
    permissions.includes('*') || permissions.includes('daily:*') || permissions.includes(p) || permissions.length === 0;

  const loadInbox = async (status: 'all' | 'new' | 'in_progress' | 'resolved' = inboxFilter) => {
    const [res, unread] = await Promise.all([
      brandingRepo.fetchInbox(status === 'all' ? {} : { status }).catch(() => ({ data: [] })),
      brandingRepo.fetchUnreadCount().catch(() => ({ unread: 0 })),
    ]);
    setInboxItems(res.data ?? []);
    setUnreadInbox(Number(unread?.unread || 0));
  };

  const refreshData = async () => {
    try {
      const [cat, ord, cust, stf, unread] = await Promise.all([
        apiJson<{ categories: CatalogCategory[]; items: CatalogItem[] }>('/api/catalog'),
        apiJson<{ orders: Order[]; items: OrderLine[] }>('/api/orders'),
        apiJson<{ data: Customer[] }>('/api/customers').catch(() => ({ data: [] })),
        apiJson<{ data: StaffMember[] }>('/api/staff').catch(() => ({ data: [] })),
        brandingRepo.fetchUnreadCount().catch(() => ({ unread: 0 })),
      ]);
      setCategories(cat.categories ?? []);
      setItems(cat.items ?? []);
      setOrders(ord.orders ?? []);
      setOrderItems(ord.items ?? []);
      setCustomers(cust.data ?? []);
      setStaff(stf.data ?? []);
      setUnreadInbox(Number(unread?.unread || 0));
      await offlineStore.writeSnapshot({ categories: cat.categories, items: cat.items, orders: ord.orders, orderItems: ord.items });
    } catch {
      const snap = await offlineStore.readSnapshot<{ categories?: CatalogCategory[]; items?: CatalogItem[]; orders?: Order[]; orderItems?: OrderLine[] }>();
      if (snap) {
        setCategories(snap.categories ?? []);
        setItems(snap.items ?? []);
        setOrders(snap.orders ?? []);
        setOrderItems(snap.orderItems ?? []);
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
      setAuthError(err instanceof Error ? err.message : tr('Sign-in failed'));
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
      setAuthError(err instanceof Error ? err.message : tr('PIN login failed'));
    }
  };

  const addToCart = (item: CatalogItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { item, quantity: 1 }];
    });
  };

  const setCartQty = (itemId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.item.id !== itemId));
    } else {
      setCart((prev) => prev.map((c) => (c.item.id === itemId ? { ...c, quantity: qty } : c)));
    }
  };

  const printReceipt = (orderId: string) => {
    window.open(`/api/orders/${encodeURIComponent(orderId)}/receipt?lang=${displayLang}`, '_blank', 'noopener');
  };

  const submitPosOrder = async () => {
    if (!cart.length || posBusy) return;
    setPosBusy(true);
    setPosNotice(null);
    const chosenCustomer = customers.find((c) => c.id === customerId);
    const payload = JSON.stringify({
      id: `ord_${crypto.randomUUID()}`,
      customer_id: customerId || null,
      customer_name: chosenCustomer?.name || customerName.trim() || tr('Walk-in customer'),
      order_type: orderType,
      payment_method: paymentMethod,
      guest_note: guestNote.trim(),
      items: cart.map((c) => ({ catalog_item_id: c.item.id, quantity: c.quantity })),
    });

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await offlineStore.queue({ url: '/api/orders', method: 'POST', body: payload, surface: 'desk', queuedAt: new Date().toISOString() });
      setCart([]);
      setGuestNote('');
      setQueuedCount((await offlineStore.queued()).length);
      setPosNotice({ tone: 'warning', text: tr('Order queued offline. It will sync when back online.') });
      setPosBusy(false);
      return;
    }

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': currentSurface() },
        credentials: 'same-origin',
        body: payload,
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        order_saved?: boolean;
        error?: string;
        message?: string;
        data?: { id?: string; order_number?: string };
      };
      if (!res.ok) {
        if (json.order_saved && json.data?.id) {
          setCart([]);
          setGuestNote('');
          setPosNotice({
            tone: 'warning',
            text: tr('Order saved, but ledger posting failed. Check Accounting.'),
            orderId: json.data.id,
          });
          await refreshData();
        } else {
          setPosNotice({
            tone: 'danger',
            text: json.message || json.error || tr('Could not save changes.'),
          });
        }
        return;
      }

      setCart([]);
      setGuestNote('');
      setCustomerId('');
      setCustomerName('');
      setPosNotice({
        tone: 'success',
        text: tr('Order {number} saved!', { number: json.data?.order_number || '' }),
        orderId: json.data?.id,
      });
      await refreshData();
    } catch (err) {
      // Only queue offline on a true network failure (TypeError from fetch)
      if (err instanceof TypeError) {
        await offlineStore.queue({ url: '/api/orders', method: 'POST', body: payload, surface: 'desk', queuedAt: new Date().toISOString() });
        setCart([]);
        setGuestNote('');
        setQueuedCount((await offlineStore.queued()).length);
        setPosNotice({ tone: 'warning', text: tr('Order queued offline. It will sync when back online.') });
      } else {
        setPosNotice({ tone: 'danger', text: err instanceof Error ? err.message : tr('Could not save changes.') });
      }
    } finally {
      setPosBusy(false);
    }
  };

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    setOrderError(null);
    try {
      await apiJson(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      await refreshData();
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  if (!authed) {
    return (
      <div className="ws ws-auth">
        <Card
          title={settings?.business_name ? `${settings.business_name} · ${tr('CHTH Daily')}` : tr('CHTH Daily')}
          subtitle={tr('Team operations, POS, KDS, bookings & fulfillment')}
        >
          <div style={{ display: 'grid', gap: 14, width: 320, maxWidth: '100%' }}>
            {authError && <Notice tone="danger">{authError}</Notice>}
            <Button
              variant="primary"
              type="button"
              onClick={() => {
                window.location.href = `/api/auth/chth/start?next=${encodeURIComponent(window.location.pathname)}`;
              }}
            >
              {tr('Sign in with CHTH ID')}
            </Button>
            <form onSubmit={(e) => void loginPassword(e)} style={{ display: 'grid', gap: 10 }}>
              <Field label={tr('Or Daily Password')}>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </Field>
              <Button type="submit" variant="ghost">{tr('Sign in with Password')}</Button>
            </form>
            <form onSubmit={(e) => void loginPin(e)} style={{ display: 'grid', gap: 10 }}>
              <Field label={tr('Or Staff Quick PIN')}>
                <Input dir="ltr" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder={tr('4-digit PIN')} />
              </Field>
              <Button type="submit" variant="secondary">{tr('Clock / Switch via PIN')}</Button>
            </form>
          </div>
        </Card>
      </div>
    );
  }

  const enabledModules = parseEnabledModules(settings?.enabled_modules_json);
  const cafeConfig = parseCafeModuleConfig(settings?.module_configs_json);
  const cafeNavItems: Record<string, WorkspaceNavItem<DeskTab> | null> = {
    pos: hasPerm('orders') ? { id: 'pos', label: tr('Quick POS'), icon: Plus } : null,
    orders: hasPerm('orders') ? { id: 'orders', label: tr('Orders'), icon: ShoppingBag, badge: orders.filter((o) => o.status === 'open').length } : null,
    kds: enabledModules.includes('cafe') && hasPerm('cafe') ? { id: 'kds', label: tr('Kitchen KDS'), icon: ChefHat } : null,
    inbox: hasPerm('branding.inbox.read') ? { id: 'inbox', label: bt.deskInboxTab, icon: Inbox, badge: unreadInbox } : null,
    tasks: { id: 'tasks', label: tr('Checklist'), icon: CheckSquare },
    shifts: { id: 'shifts', label: tr('Shifts'), icon: Clock },
  };
  const orderedCafeNav = cafeConfig.dailyTabs
    .filter((t) => t.enabled)
    .map((t) => cafeNavItems[t.id])
    .filter((item): item is WorkspaceNavItem<DeskTab> => Boolean(item));
  const nav: WorkspaceNavItem<DeskTab>[] = [
    ...orderedCafeNav,
    ...(enabledModules.includes('service') && (hasPerm('book') || hasPerm('service')) ? [{ id: 'book' as const, label: tr('Bookings'), icon: CalendarDays }] : []),
    ...(enabledModules.includes('store') && hasPerm('store') ? [{ id: 'store' as const, label: tr('Fulfillment'), icon: PackageCheck }] : []),
    ...(enabledModules.includes('gym') && hasPerm('gym') ? [{ id: 'gym' as const, label: tr('Gym Check-in'), icon: Dumbbell }] : []),
  ];

  const posFilteredItems = items.filter((item) => {
    if (item.is_active === 0) return false;
    if (posCategory && item.category_id !== posCategory) return false;
    const q = posSearch.trim().toLowerCase();
    if (!q) return true;
    return item.name.toLowerCase().includes(q) || (item.description || '').toLowerCase().includes(q);
  });

  const cartSubtotal = cart.reduce((sum, c) => sum + c.quantity * Number(c.item.base_price || 0), 0);
  const taxRate = Number(settings?.tax_rate || 0);
  const cartTax = Number(((cartSubtotal * taxRate) / 100).toFixed(2));
  const cartTotal = cartSubtotal + cartTax;

  const itemsByOrder = new Map<string, OrderLine[]>();
  for (const line of orderItems) {
    const arr = itemsByOrder.get(line.order_id) ?? [];
    arr.push(line);
    itemsByOrder.set(line.order_id, arr);
  }
  const visibleOrders = orderFilter === 'all' ? orders : orders.filter((o) => o.status === orderFilter);

  const displayName = settings?.business_name && settings.business_name !== 'CHTH Business'
    ? settings.business_name
    : tr('CHTH Daily');

  return (
    <WorkspaceShell
      kind="Daily"
      businessName={displayName}
      logoUrl={settings?.logo_url}
      nav={nav}
      active={tab}
      onNavigate={(next) => {
        setTab(next);
        if (next === 'inbox') {
          void loadInbox(inboxFilter);
        }
      }}
      theme={theme}
      onToggleTheme={onToggleTheme}
      offline={offline}
      queuedChanges={queuedCount}
      onSignOut={() => void apiJson('/api/auth/logout', { method: 'POST' }).then(() => setAuthed(false))}
    >
      {tab === 'pos' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ flex: '999 1 420px', minWidth: 0, display: 'grid', gap: 12 }}>
            {posNotice && (
              <Notice tone={posNotice.tone}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span>{posNotice.text}</span>
                  {posNotice.orderId && (
                    <Button size="sm" variant="secondary" icon={<Printer width={14} height={14} />} onClick={() => printReceipt(posNotice.orderId!)}>
                      {tr('Print receipt')}
                    </Button>
                  )}
                </div>
              </Notice>
            )}

            <Card title={tr('Quick POS')}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <Input
                    placeholder={tr('Search menu or catalog...')}
                    value={posSearch}
                    onChange={(e) => setPosSearch(e.target.value)}
                  />
                </div>
                <Select aria-label={tr('Category')} value={posCategory} onChange={(e) => setPosCategory(e.target.value)}>
                  <option value="">{tr('All categories')}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
                {posFilteredItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      border: '1px solid var(--chth-line)',
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong style={{ display: 'block', fontSize: 14 }}>{item.name}</strong>
                      <span className="tabular" style={{ fontSize: 13, color: 'var(--ws-muted)' }}>
                        {formatMoney(item.base_price, { currency: settings?.currency, locale })}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      {!item.is_in_stock ? (
                        <Badge tone="danger">{tr('Out of stock')}</Badge>
                      ) : (
                        <Badge tone="accent">{item.item_type === 'menu_item' ? tr('Menu') : tr(`Item type: ${item.item_type}`)}</Badge>
                      )}
                      <Button variant="primary" size="sm" disabled={!item.is_in_stock} onClick={() => addToCart(item)}>
                        {tr('Add')}
                      </Button>
                    </div>
                  </div>
                ))}
                {posFilteredItems.length === 0 && (
                  <p style={{ opacity: 0.75, margin: 0 }}>{tr('No catalog items yet.')}</p>
                )}
              </div>
            </Card>
          </div>

          <div style={{ flex: '1 1 290px', minWidth: 0 }}>
            <Card title={tr('Current Ticket')} subtitle={formatNumber(cart.reduce((s, c) => s + c.quantity, 0), locale)}>
              <div style={{ display: 'grid', gap: 10 }}>
                {cart.length === 0 ? (
                  <p style={{ opacity: 0.75, margin: 0 }}>{tr('Cart is empty')}</p>
                ) : (
                  cart.map((c) => (
                    <div key={c.item.id} style={{ display: 'grid', gap: 6, paddingBottom: 8, borderBottom: '1px solid var(--chth-line)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 13 }}>{c.item.name}</strong>
                        <span className="tabular" style={{ fontSize: 13 }}>
                          {formatMoney(c.quantity * c.item.base_price, { currency: settings?.currency, locale })}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <Stepper
                          value={formatNumber(c.quantity, locale)}
                          label={c.item.name}
                          onDecrement={() => setCartQty(c.item.id, c.quantity - 1)}
                          onIncrement={() => setCartQty(c.item.id, c.quantity + 1)}
                        />
                        <Button size="sm" variant="danger-ghost" icon={<Trash2 width={14} height={14} />} onClick={() => setCartQty(c.item.id, 0)}>
                          {tr('Remove')}
                        </Button>
                      </div>
                    </div>
                  ))
                )}

                <Field label={tr('Customer')}>
                  <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                    <option value="">{tr('Walk-in customer')}</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} · {c.phone}</option>
                    ))}
                  </Select>
                </Field>
                {!customerId && (
                  <Field label={tr('Name')}>
                    <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={tr('Walk-in customer')} />
                  </Field>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <Field label={tr('Order type')}>
                    <Select value={orderType} onChange={(e) => setOrderType(e.target.value as OrderType)}>
                      <option value="pos_sale">{tr('POS sale')}</option>
                      <option value="dine_in">{tr('Dine in')}</option>
                      <option value="pickup">{tr('Pickup')}</option>
                    </Select>
                  </Field>
                  <Field label={tr('Payment method')}>
                    <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'card' | 'cash')}>
                      <option value="card">{tr('Card')}</option>
                      <option value="cash">{tr('Cash')}</option>
                    </Select>
                  </Field>
                </div>

                <Field label={tr('Table / Note')}>
                  <Input value={guestNote} onChange={(e) => setGuestNote(e.target.value)} />
                </Field>

                <div style={{ borderTop: '1px solid var(--chth-line)', paddingTop: 8, display: 'grid', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>{tr('Subtotal')}</span>
                    <span className="tabular">{formatMoney(cartSubtotal, { currency: settings?.currency, locale })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15 }}>
                    <span>{tr('Total')}</span>
                    <span className="tabular">{formatMoney(cartTotal, { currency: settings?.currency, locale })}</span>
                  </div>
                </div>

                <Button variant="primary" disabled={!cart.length || posBusy} loading={posBusy} onClick={() => void submitPosOrder()}>
                  {tr('Charge & Complete')}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <Card title={tr('Recent Orders')}>
          {orderError && <div style={{ marginBottom: 10 }}><Notice tone="danger">{orderError}</Notice></div>}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            {(['all', 'open', 'in_progress', 'fulfilled', 'cancelled'] as const).map((status) => (
              <Button
                key={status}
                size="sm"
                variant={orderFilter === status ? 'primary' : 'ghost'}
                onClick={() => setOrderFilter(status)}
              >
                {status === 'all' ? tr('All')
                  : status === 'open' ? tr('Open')
                    : status === 'in_progress' ? tr('In progress')
                      : status === 'fulfilled' ? tr('Fulfilled')
                        : tr('Cancelled')}
              </Button>
            ))}
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            {visibleOrders.map((o) => {
              const lines = itemsByOrder.get(o.id) ?? [];
              const badgeTone = o.status === 'fulfilled' ? 'positive' : o.status === 'cancelled' ? 'danger' : o.status === 'in_progress' ? 'accent' : 'warning';
              const typeLabel =
                o.order_type === 'pos_sale' ? tr('POS sale')
                  : o.order_type === 'dine_in' ? tr('Dine in')
                    : o.order_type === 'pickup' ? tr('Pickup')
                      : o.order_type === 'shipping' ? tr('Shipping')
                        : o.order_type;
              const statusLabel =
                o.status === 'open' ? tr('Open')
                  : o.status === 'in_progress' ? tr('In progress')
                    : o.status === 'fulfilled' ? tr('Fulfilled')
                      : o.status === 'cancelled' ? tr('Cancelled')
                        : o.status;
              return (
                <div key={o.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong className="tabular" dir="ltr">{o.order_number}</strong>
                      <span>· {o.customer_name}</span>
                      <Badge>{typeLabel}</Badge>
                      <Badge tone={badgeTone}>{statusLabel}</Badge>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="tabular" style={{ fontWeight: 700 }}>{formatMoney(o.total_amount, { currency: o.currency || settings?.currency, locale })}</span>
                      <Button size="sm" variant="secondary" icon={<Printer width={14} height={14} />} onClick={() => printReceipt(o.id)}>
                        {tr('Print receipt')}
                      </Button>
                    </div>
                  </div>

                  {lines.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 13, color: 'var(--ws-muted)' }}>
                      {lines.map((l) => (
                        <span key={l.id}>{formatNumber(l.quantity, locale)}× {l.item_name}</span>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--ws-muted)' }}>
                      {formatDisplayDate(o.created_at, displayLang)} · {formatTime24h(o.created_at, displayLang)}
                    </span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {o.status === 'open' && (
                        <Button size="sm" variant="secondary" onClick={() => void updateOrderStatus(o.id, 'in_progress')}>
                          {tr('Start preparing')}
                        </Button>
                      )}
                      {(o.status === 'open' || o.status === 'in_progress') && (
                        <Button size="sm" variant="primary" onClick={() => void updateOrderStatus(o.id, 'fulfilled')}>
                          {tr('Complete')}
                        </Button>
                      )}
                      {o.status !== 'cancelled' && o.status !== 'fulfilled' && (
                        <Button size="sm" variant="danger-ghost" onClick={() => void updateOrderStatus(o.id, 'cancelled')}>
                          {tr('Cancel order')}
                        </Button>
                      )}
                      {o.status === 'cancelled' && (
                        <Button size="sm" variant="ghost" onClick={() => void updateOrderStatus(o.id, 'open')}>
                          {tr('Reopen')}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {visibleOrders.length === 0 && <p style={{ opacity: 0.75, margin: 0 }}>{tr('No orders yet.')}</p>}
          </div>
        </Card>
      )}

      {tab === 'kds' && (
        <Suspense fallback={<Notice>{tr('Loading KDS…')}</Notice>}>
          <CafeDeskPanel />
        </Suspense>
      )}

      {tab === 'book' && (
        <Suspense fallback={<Notice>{tr('Loading bookings…')}</Notice>}>
          <ServiceDeskPanel items={items.filter((i) => i.item_type === 'service' || i.item_type === 'bookable')} />
        </Suspense>
      )}

      {tab === 'store' && (
        <Suspense fallback={<Notice>{tr('Loading store fulfillment…')}</Notice>}>
          <StoreDeskPanel currency={settings?.currency || 'IRT'} />
        </Suspense>
      )}

      {tab === 'gym' && (
        <Card title={tr('Member Check-in')} subtitle={tr('Fast desk check-in via customer ID or QR')}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apiJson('/api/modules/gym/checkins', { method: 'POST', body: JSON.stringify({ customer_id: checkinId }) })
                .then(() => { setCheckinMsg(checkinId); setCheckinId(''); })
                .catch(() => setCheckinMsg(null));
            }}
            style={{ display: 'flex', gap: 8, maxWidth: 420 }}
          >
            <Input placeholder={tr('Customer ID')} value={checkinId} onChange={(e) => setCheckinId(e.target.value)} required />
            <Button variant="primary" type="submit">{tr('Check In')}</Button>
          </form>
          {checkinMsg && <div style={{ marginTop: 10 }}><Notice tone="success">{checkinMsg}</Notice></div>}
        </Card>
      )}

      {tab === 'inbox' && (
        <Card title={bt.deskInboxTab}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            {(['all', 'new', 'in_progress', 'resolved'] as const).map((st) => (
              <Button
                key={st}
                size="sm"
                variant={inboxFilter === st ? 'primary' : 'ghost'}
                onClick={() => { setInboxFilter(st); void loadInbox(st); }}
              >
                {st === 'all' ? tr('All') : st === 'new' ? tr('New') : st === 'in_progress' ? tr('In progress') : tr('Resolved')}
              </Button>
            ))}
          </div>
          <div style={{ display: 'grid', gap: 10 }}>
            {inboxItems.map((item) => {
              const stLabel = item.status === 'resolved' ? tr('Resolved') : item.status === 'in_progress' ? tr('In progress') : tr('New');
              const stTone = item.status === 'resolved' ? 'positive' : item.status === 'in_progress' ? 'accent' : 'warning';
              return (
                <div key={item.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{item.sender_name || item.company_name || item.kind}</strong>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Badge>{item.subtype || item.kind}</Badge>
                      <Badge tone={stTone}>{stLabel}</Badge>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 13 }}>{item.message}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--ws-muted)' }}>{formatJalaliDate(item.created_at, lang)}</span>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {item.status !== 'in_progress' && item.status !== 'resolved' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void brandingRepo.updateInboxItem(item.id, { status: 'in_progress' }).then(() => loadInbox(inboxFilter))}
                        >
                          {tr('Mark in progress')}
                        </Button>
                      )}
                      {item.status !== 'resolved' && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => void brandingRepo.updateInboxItem(item.id, { status: 'resolved' }).then(() => loadInbox(inboxFilter))}
                        >
                          {tr('Resolve')}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {inboxItems.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>{bt.noMessages}</p>}
          </div>
        </Card>
      )}

      {tab === 'tasks' && <DeskChecklistSection staff={staff} />}
      {tab === 'shifts' && <DeskShiftsSection staff={staff} currency={settings?.currency} />}
    </WorkspaceShell>
  );
}
