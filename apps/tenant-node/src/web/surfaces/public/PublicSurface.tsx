import React, { useEffect, useState } from 'react';
import { ModuleGate, useLicense } from '@chth/auth-sdk/react';
import { Badge, Button, Card, Field, Input, Notice } from '@chth/ui';
import type { BusinessSettings, CatalogCategory, CatalogItem } from '@chth/types';
import { Calendar, Dumbbell, ShoppingBag, Sparkles, UtensilsCrossed } from 'lucide-react';
import { apiJson } from '../../offline.ts';

export default function PublicSurface({
  settings,
  theme,
  onToggleTheme,
}: {
  settings: BusinessSettings | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  const { vertical, hasModule } = useLicense();
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number }[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [orderDone, setOrderDone] = useState<string | null>(null);
  const [bookingStart, setBookingStart] = useState('');
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);
  const tableParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('table') : null;

  useEffect(() => {
    void apiJson<{ categories: CatalogCategory[]; items: CatalogItem[] }>('/api/catalog')
      .then((res) => {
        setCategories(res.categories ?? []);
        setItems(res.items ?? []);
      })
      .catch(() => {});
  }, []);

  const addToCart = (item: CatalogItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { item, quantity: 1 }];
    });
  };

  const subtotal = cart.reduce((sum, c) => sum + c.item.base_price * c.quantity, 0);

  const submitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;
    const res = await apiJson<{ data: { order_number: string } }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customer_name: customerName || 'Guest',
        table_id: tableParam,
        guest_note: guestNote,
        order_type: hasModule('cafe-menu') ? (tableParam ? 'dine_in' : 'pickup') : 'shipping',
        items: cart.map((c) => ({ catalog_item_id: c.item.id, quantity: c.quantity })),
      }),
    });
    setOrderDone(`Order ${res.data.order_number} received!`);
    setCart([]);
  };

  const submitQuickBooking = async (itemId: string) => {
    if (!bookingStart) return;
    const res = await apiJson<{ id: string }>('/api/modules/booking/appointments', {
      method: 'POST',
      body: JSON.stringify({
        catalog_item_id: itemId,
        customer_name: customerName || 'Guest',
        start_at: new Date(bookingStart).toISOString(),
      }),
    });
    setBookingMsg(`Appointment booked (${res.id}).`);
  };

  return (
    <div style={{ minHeight: '100dvh', maxWidth: 1120, margin: '0 auto', padding: '24px 20px' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {settings?.logo_url && (
            <img src={settings.logo_url} alt={settings.business_name} style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover' }} />
          )}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{settings?.business_name || 'CHTH Storefront'}</h1>
              <Badge tone="accent">{vertical.toUpperCase()}</Badge>
              {tableParam && <Badge tone="success">Table {tableParam}</Badge>}
            </div>
            {settings?.tagline && <p style={{ margin: '2px 0 0', fontSize: 13, opacity: 0.75 }}>{settings.tagline}</p>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <a href="/api/auth/chth/start" style={{ fontSize: 13, textDecoration: 'none', color: 'var(--chth-accent, #f59e0b)' }}>
            Sign in with CHTH ID
          </a>
          <a href="/desk" style={{ fontSize: 13, opacity: 0.75, textDecoration: 'none', color: 'inherit' }}>Desk</a>
          <a href="/admin" style={{ fontSize: 13, opacity: 0.75, textDecoration: 'none', color: 'inherit' }}>Admin</a>
          <Button size="sm" variant="secondary" onClick={onToggleTheme}>{theme === 'dark' ? 'Light' : 'Dark'}</Button>
        </div>
      </header>

      {settings?.shout_out && (
        <div style={{ marginBottom: 16 }}>
          <Notice tone="info">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Sparkles width={14} height={14} />
              {settings.shout_out}
            </span>
          </Notice>
        </div>
      )}

      {orderDone && <div style={{ marginBottom: 16 }}><Notice tone="success">{orderDone}</Notice></div>}
      {bookingMsg && <div style={{ marginBottom: 16 }}><Notice tone="success">{bookingMsg}</Notice></div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <ModuleGate module="cafe-menu"><Badge tone="accent"><UtensilsCrossed width={12} height={12} /> Digital Menu</Badge></ModuleGate>
            <ModuleGate module="storefront"><Badge tone="accent"><ShoppingBag width={12} height={12} /> Storefront</Badge></ModuleGate>
            <ModuleGate module="booking"><Badge tone="accent"><Calendar width={12} height={12} /> Booking</Badge></ModuleGate>
            <ModuleGate module="gym"><Badge tone="accent"><Dumbbell width={12} height={12} /> Gym Coaching</Badge></ModuleGate>
          </div>

          {categories.length === 0 && items.length === 0 ? (
            <Card title="Catalog is empty" subtitle="Sign in to /admin to add menu items, products, or bookable services.">
              <Button variant="secondary" onClick={() => { window.location.href = '/admin'; }}>Open Admin Setup</Button>
            </Card>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
              {items.map((item) => (
                <Card
                  key={item.id}
                  title={item.name}
                  subtitle={`${item.item_type} · ${settings?.currency || 'USD'} ${item.base_price.toFixed(2)}`}
                  action={item.badge ? <Badge tone="accent">{item.badge}</Badge> : undefined}
                >
                  {item.description && <p style={{ fontSize: 12, opacity: 0.78, margin: '0 0 10px' }}>{item.description}</p>}
                  {item.item_type === 'bookable' || item.item_type === 'service' ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <Input type="datetime-local" value={bookingStart} onChange={(e) => setBookingStart(e.target.value)} />
                      <Button size="sm" onClick={() => void submitQuickBooking(item.id)}>Reserve Slot</Button>
                    </div>
                  ) : (
                    <Button size="sm" disabled={!item.is_in_stock} onClick={() => addToCart(item)}>
                      {item.is_in_stock ? 'Add to Cart' : 'Out of Stock'}
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>

        <Card title="Your Order" subtitle={`${cart.length} item(s) · ${settings?.currency || 'USD'} ${subtotal.toFixed(2)}`}>
          <form onSubmit={(e) => void submitOrder(e)} style={{ display: 'grid', gap: 10 }}>
            {cart.map((c) => (
              <div key={c.item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>{c.quantity}× {c.item.name}</span>
                <span>{(c.quantity * c.item.base_price).toFixed(2)}</span>
              </div>
            ))}
            <Field label="Your name">
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Walk-in / Guest" />
            </Field>
            <Field label="Note">
              <Input value={guestNote} onChange={(e) => setGuestNote(e.target.value)} placeholder="Optional instructions" />
            </Field>
            <Button type="submit" disabled={!cart.length}>Place Order</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
