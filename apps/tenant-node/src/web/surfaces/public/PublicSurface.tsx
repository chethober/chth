import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Notice, Select, useLocale } from '@chth/ui';
import type { BusinessSettings, CatalogCategory, CatalogItem, PaymentProviderId } from '@chth/types';
import { Calendar, CheckCircle2, ShoppingBag, Sparkles, Truck, UtensilsCrossed } from 'lucide-react';
import { apiJson } from '../../offline.ts';
import { BRANDING_COPY, resolveBrandingLang } from '../../branding/i18n.ts';
import { PublicBrandingPages, type PublicBrandingPageKind } from '../../branding/PublicBrandingPages.tsx';

function surfaceUrl(target: 'daily' | 'admin'): string {
  if (typeof window === 'undefined') return `/${target}`;
  const h = window.location.hostname.toLowerCase();
  if (h === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.endsWith('.workers.dev') || h.endsWith('.chth.app')) {
    return `/${target}`;
  }
  const bare = h.replace(/^(admin|daily|desk|www)\./, '');
  return `${window.location.protocol}//${target}.${bare}`;
}

function resolvePublicRoute(): 'home' | PublicBrandingPageKind {
  if (typeof window === 'undefined') return 'home';
  const p = window.location.pathname;
  if (p === '/about') return 'about';
  if (p === '/contact') return 'contact';
  if (p === '/feedback') return 'feedback';
  if (p === '/partnership') return 'partnership';
  return 'home';
}

export default function PublicSurface({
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
  const [route, setRoute] = useState<'home' | PublicBrandingPageKind>(() => resolvePublicRoute());
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [shippingZones, setShippingZones] = useState<Record<string, any>[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProviderId>('stripe');
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number }[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [orderDone, setOrderDone] = useState<string | null>(null);

  // Booking Slot Calendar state
  const [selectedService, setSelectedService] = useState<CatalogItem | null>(null);
  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState<{ start_at: string; end_at: string; available: boolean }[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);

  const tableParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('table') : null;

  const navigate = (path: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState({}, '', path + window.location.search);
    }
    setRoute(path === '/about' ? 'about' : path === '/contact' ? 'contact' : path === '/feedback' ? 'feedback' : path === '/partnership' ? 'partnership' : 'home');
  };

  useEffect(() => {
    const onPop = () => setRoute(resolvePublicRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    void apiJson<{ categories: CatalogCategory[]; items: CatalogItem[] }>('/api/catalog')
      .then((res) => {
        setCategories(res.categories ?? []);
        setItems(res.items ?? []);
      })
      .catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/store/shipping-zones')
      .then((res) => {
        const zones = res.data ?? [];
        setShippingZones(zones);
        if (zones[0]?.id) setSelectedZoneId(zones[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedService) return;
    void apiJson<{ slots: { start_at: string; end_at: string; available: boolean }[] }>(
      `/api/modules/book/availability?catalog_item_id=${encodeURIComponent(selectedService.id)}&date=${encodeURIComponent(bookingDate)}`,
    )
      .then((res) => {
        setSlots(res.slots ?? []);
        setSelectedSlot('');
      })
      .catch(() => setSlots([]));
  }, [selectedService, bookingDate]);

  const addToCart = (item: CatalogItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { item, quantity: 1 }];
    });
  };

  const subtotal = cart.reduce((sum, c) => sum + c.item.base_price * c.quantity, 0);
  const activeZone = shippingZones.find((z) => z.id === selectedZoneId);
  const freeThreshold = activeZone?.free_over_subtotal ? Number(activeZone.free_over_subtotal) : null;
  const needsShipping = cart.some((c) => c.item.item_type === 'physical');
  const shippingFee = needsShipping && activeZone
    ? freeThreshold !== null && subtotal >= freeThreshold ? 0 : Number(activeZone.flat_rate || 0)
    : 0;
  const grandTotal = subtotal + shippingFee;

  const submitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;
    const isCafe = cart.some((c) => c.item.item_type === 'menu_item');
    const res = await apiJson<{ data: { id: string; order_number: string } }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customer_name: customerName || 'Guest',
        table_id: tableParam,
        guest_note: guestNote,
        order_type: isCafe ? (tableParam ? 'dine_in' : 'pickup') : 'shipping',
        items: cart.map((c) => ({ catalog_item_id: c.item.id, quantity: c.quantity })),
      }),
    });

    if (needsShipping && res.data?.id) {
      await apiJson('/api/modules/store/checkout', {
        method: 'POST',
        body: JSON.stringify({
          order_id: res.data.id,
          provider: paymentProvider,
          zone_id: selectedZoneId || null,
          recipient: { name: customerName || 'Guest', note: guestNote },
        }),
      }).catch(() => {});
    }

    setOrderDone(`Order ${res.data.order_number} received!`);
    setCart([]);
  };

  const submitSlotBooking = async () => {
    if (!selectedService || !selectedSlot) return;
    const res = await apiJson<{ id: string }>('/api/modules/book/appointments', {
      method: 'POST',
      body: JSON.stringify({
        catalog_item_id: selectedService.id,
        customer_name: customerName || 'Guest',
        start_at: selectedSlot,
      }),
    });
    setBookingMsg(`Booked ${selectedService.name} at ${new Date(selectedSlot).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${res.id})`);
    setSelectedSlot('');
  };

  const bookableItems = items.filter((i) => i.item_type === 'service' || i.item_type === 'bookable');
  const storeItems = items.filter((i) => i.item_type === 'physical');
  const menuItems = items.filter((i) => i.item_type === 'menu_item');

  return (
    <div style={{ minHeight: '100dvh', maxWidth: 1160, margin: '0 auto', padding: '24px 20px' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {settings?.logo_url && (
            <img src={settings.logo_url} alt={settings.business_name} style={{ width: 44, height: 44, borderRadius: 12, objectFit: 'cover' }} />
          )}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{settings?.business_name || 'CHTH Business'}</h1>
              <Badge tone="accent">{(settings?.vertical || 'general').toUpperCase()}</Badge>
              {tableParam && <Badge tone="success">Table {tableParam}</Badge>}
            </div>
            {settings?.tagline && <p style={{ margin: '2px 0 0', fontSize: 13, opacity: 0.75 }}>{settings.tagline}</p>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }} aria-label="Branding navigation">
            {(
              [
                ['/', bt.navHome],
                ['/about', bt.navAbout],
                ['/contact', bt.navContact],
                ['/feedback', bt.navFeedback],
                ['/partnership', bt.navPartnership],
              ] as const
            ).map(([path, label]) => (
              <Button
                key={path}
                size="sm"
                variant={(path === '/' && route === 'home') || path === `/${route}` ? 'primary' : 'ghost'}
                onClick={() => navigate(path)}
              >
                {label}
              </Button>
            ))}
          </nav>
          <a href="/api/auth/chth/start" style={{ fontSize: 13, textDecoration: 'none', color: 'var(--chth-accent-text, #f59e0b)', fontWeight: 600 }}>
            {lang === 'fa' ? 'ورود با CHTH ID' : 'Sign in with CHTH ID'}
          </a>
          <a href={surfaceUrl('daily')} style={{ fontSize: 13, opacity: 0.75, textDecoration: 'none', color: 'inherit' }}>
            {lang === 'fa' ? 'پیشخوان' : 'Daily'}
          </a>
          <a href={surfaceUrl('admin')} style={{ fontSize: 13, opacity: 0.75, textDecoration: 'none', color: 'inherit' }}>
            {lang === 'fa' ? 'مدیریت' : 'Admin'}
          </a>
          <Button size="sm" variant="secondary" onClick={() => setLocale(locale === 'fa' ? 'en' : 'fa')}>
            {locale === 'fa' ? 'EN' : 'فا'}
          </Button>
          <Button size="sm" variant="secondary" onClick={onToggleTheme}>
            {lang === 'fa' ? (theme === 'dark' ? 'روشن' : 'تیره') : (theme === 'dark' ? 'Light' : 'Dark')}
          </Button>
        </div>
      </header>

      {orderDone && <div style={{ marginBottom: 16 }}><Notice tone="success">{orderDone}</Notice></div>}
      {bookingMsg && <div style={{ marginBottom: 16 }}><Notice tone="success">{bookingMsg}</Notice></div>}

      {route !== 'home' ? (
        <PublicBrandingPages page={route} settings={settings} onNavigate={navigate} />
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(300px, 1fr)', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 20 }}>
          {/* Cafe Menu Section */}
          {menuItems.length > 0 && (
            <Card title="Menu" subtitle={`${categories.length} categories`} action={<UtensilsCrossed width={18} height={18} />}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {menuItems.map((item) => (
                  <div key={item.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{item.name}</strong>
                      <Badge>{item.base_price.toFixed(2)} {settings?.currency || 'USD'}</Badge>
                    </div>
                    {item.description && <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>{item.description}</p>}
                    <Button size="sm" onClick={() => addToCart(item)}>Add to Order</Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Store Product Gallery */}
          {storeItems.length > 0 && (
            <Card title="Storefront" subtitle="Variant-ready retail & merch" action={<ShoppingBag width={18} height={18} />}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {storeItems.map((item) => (
                  <div key={item.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                    {item.image_url && <img src={item.image_url} alt={item.name} style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 8 }} />}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{item.name}</strong>
                      <Badge tone="accent">{item.base_price.toFixed(2)} {settings?.currency || 'USD'}</Badge>
                    </div>
                    {item.description && <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>{item.description}</p>}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, opacity: 0.7 }}>{item.is_in_stock ? 'In Stock' : 'Sold Out'}</span>
                      <Button size="sm" disabled={!item.is_in_stock} onClick={() => addToCart(item)}>Add to Cart</Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Book: Service Cards + Interactive Slot Calendar Grid */}
          {bookableItems.length > 0 && (
            <Card title="Book an Appointment" subtitle="Pick a service, date & conflict-free time slot" action={<Calendar width={18} height={18} />}>
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 10 }}>
                  {bookableItems.map((svc) => (
                    <div
                      key={svc.id}
                      onClick={() => setSelectedService(svc)}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        cursor: 'pointer',
                        border: selectedService?.id === svc.id ? '2px solid var(--chth-accent, #f59e0b)' : '1px solid var(--chth-line)',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{svc.name}</strong>
                        <Badge>{svc.duration_minutes || 30}m</Badge>
                      </div>
                      <span style={{ fontSize: 13, opacity: 0.8 }}>{svc.base_price.toFixed(2)} {settings?.currency || 'USD'}</span>
                    </div>
                  ))}
                </div>

                {selectedService && (
                  <div style={{ padding: 14, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <strong>Available Slots · {selectedService.name}</strong>
                      <Input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} style={{ maxWidth: 180 }} />
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {slots.map((s) => (
                        <Button
                          key={s.start_at}
                          size="sm"
                          disabled={!s.available}
                          variant={selectedSlot === s.start_at ? 'primary' : 'ghost'}
                          onClick={() => setSelectedSlot(s.start_at)}
                        >
                          {new Date(s.start_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </Button>
                      ))}
                      {slots.length === 0 && <span style={{ fontSize: 13, opacity: 0.7 }}>No slots available for this date.</span>}
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Input placeholder="Your name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                      <Button disabled={!selectedSlot} onClick={() => void submitSlotBooking()}>Confirm Slot</Button>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}

          {items.length === 0 && (
            <Card title="Catalog" subtitle="Ready for products, menu items, services & classes" action={<Sparkles width={18} height={18} />}>
              <p style={{ margin: 0, opacity: 0.75 }}>No catalog items yet. Add items from your Admin dashboard.</p>
            </Card>
          )}
        </div>

        {/* Unified Slide-Over / Sidebar Cart & Checkout */}
        <Card title="Your Cart" subtitle={`${cart.reduce((s, c) => s + c.quantity, 0)} item(s)`} action={<ShoppingBag width={18} height={18} />}>
          <form onSubmit={(e) => void submitOrder(e)} style={{ display: 'grid', gap: 12 }}>
            {cart.map((c) => (
              <div key={c.item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                <span>{c.quantity}× {c.item.name}</span>
                <span>{(c.item.base_price * c.quantity).toFixed(2)}</span>
              </div>
            ))}

            {freeThreshold !== null && needsShipping && (
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(16,185,129,0.08)', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                {subtotal >= freeThreshold ? <CheckCircle2 width={16} height={16} /> : <Truck width={16} height={16} />}
                <span>
                  {subtotal >= freeThreshold
                    ? 'Free shipping unlocked!'
                    : `Add ${(freeThreshold - subtotal).toFixed(2)} more for free shipping`}
                </span>
              </div>
            )}

            <Field label="Your Name">
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Guest" />
            </Field>
            <Field label="Notes / Address">
              <Input value={guestNote} onChange={(e) => setGuestNote(e.target.value)} placeholder="Delivery address or table note" />
            </Field>

            {needsShipping && shippingZones.length > 0 && (
              <Field label="Shipping Zone">
                <Select value={selectedZoneId} onChange={(e) => setSelectedZoneId(e.target.value)}>
                  {shippingZones.map((z) => (
                    <option key={z.id} value={z.id}>{z.name} ({Number(z.flat_rate || 0).toFixed(2)})</option>
                  ))}
                </Select>
              </Field>
            )}

            {needsShipping && (
              <Field label="Payment Gateway">
                <Select value={paymentProvider} onChange={(e) => setPaymentProvider(e.target.value as PaymentProviderId)}>
                  <option value="stripe">Stripe (Card / Apple Pay)</option>
                  <option value="zarinpal">Zarinpal</option>
                </Select>
              </Field>
            )}

            <div style={{ borderTop: '1px solid var(--chth-line)', paddingTop: 10, display: 'grid', gap: 4 }}>
              {shippingFee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, opacity: 0.8 }}>
                  <span>Shipping</span>
                  <span>{shippingFee.toFixed(2)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Total</span>
                <span>{grandTotal.toFixed(2)} {settings?.currency || 'USD'}</span>
              </div>
            </div>
            <Button type="submit" disabled={cart.length === 0}>Place Order</Button>
          </form>
        </Card>
      </div>
      )}
    </div>
  );
}
