import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Notice, Select, formatMoney, useLocale } from '@chth/ui';
import type { BusinessSettings, CatalogCategory, CatalogItem, PaymentProviderId } from '@chth/types';
import { CheckCircle2, ShoppingBag, Sparkles, Truck, UtensilsCrossed } from 'lucide-react';
import { apiJson } from '../../offline.ts';
import { parseCafeModuleConfig, parseEnabledModules } from '../../cafeConfig.ts';
import { BRANDING_COPY, resolveBrandingLang } from '../../branding/i18n.ts';
import { PublicBrandingPages, type PublicBrandingPageKind } from '../../branding/PublicBrandingPages.tsx';

const ServicePublicPanel = lazy(() => import('@chth/module-service/web/public'));

const StorePublicPanel = lazy(() => import('@chth/module-store/web/public'));

const CafePublicPanel = lazy(() => import('@chth/module-cafe/web/public'));

function surfaceUrl(target: 'daily' | 'admin'): string {
  if (typeof window === 'undefined') return `/${target}`;
  const h = window.location.hostname.toLowerCase();
  if (h === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(h) || h.endsWith('.workers.dev') || h.endsWith('.chth.app')) {
    return `/${target}`;
  }
  const bare = h.replace(/^(admin|daily|desk|www)\./, '');
  return `${window.location.protocol}//${target}.${bare}`;
}

function brandingPageOf(path: string): PublicBrandingPageKind | null {
  if (path === '/about' || path === '/contact' || path === '/feedback' || path === '/partnership') {
    return path.slice(1) as PublicBrandingPageKind;
  }
  return null;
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
  const [pathname, setPathname] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [shippingZones, setShippingZones] = useState<Record<string, any>[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProviderId>('stripe');
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number }[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [orderDone, setOrderDone] = useState<string | null>(null);

  const tableParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('table') : null;

  const navigate = (nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath + window.location.search);
    }
    setPathname(nextPath);
  };

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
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

  const bookableItems = items.filter((i) => i.item_type === 'service' || i.item_type === 'bookable');
  const storeItems = items.filter((i) => i.item_type === 'physical');
  const menuItems = items.filter((i) => i.item_type === 'menu_item');

  const isMenuRoute = pathname === '/menu' || pathname.startsWith('/menu/');
  const menuTrackMatch = pathname.match(/^\/menu\/track\/([^/]+)/);
  const menuTrackCode = menuTrackMatch ? decodeURIComponent(menuTrackMatch[1]!) : undefined;
  const isStoreRoute = pathname === '/store' || pathname.startsWith('/store/');
  const storeTrackMatch = pathname.match(/^\/store\/track\/([^/]+)/);
  const storeTrackCode = storeTrackMatch ? decodeURIComponent(storeTrackMatch[1]!) : undefined;
  const manageMatch = pathname.match(/^\/book\/manage\/([^/]+)$/);
  const manageToken = manageMatch ? decodeURIComponent(manageMatch[1]!) : undefined;
  const bookingOnlyRoute = pathname === '/book' || Boolean(manageToken);
  const brandingPage = brandingPageOf(pathname);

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
          <nav style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }} aria-label="Site">
            {(
              [
                ['/', bt.navHome],
                ['/about', bt.navAbout],
                ['/contact', bt.navContact],
                ['/feedback', bt.navFeedback],
                ['/partnership', bt.navPartnership],
                ['/menu', lang === 'fa' ? 'منو' : 'Menu'],
                ['/book', lang === 'fa' ? 'رزرو نوبت' : 'Book'],
                ['/store', lang === 'fa' ? 'فروشگاه' : 'Store'],
              ] as const
            ).map(([path, label]) => {
              const active = path === '/book'
                ? bookingOnlyRoute
                : path === '/store'
                  ? isStoreRoute
                  : path === '/menu'
                    ? isMenuRoute
                    : pathname === path;
              return (
                <Button
                  key={path}
                  size="sm"
                  variant={active ? 'primary' : 'ghost'}
                  onClick={() => navigate(path)}
                >
                  {label}
                </Button>
              );
            })}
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

      {brandingPage ? (
        <PublicBrandingPages page={brandingPage} settings={settings} onNavigate={navigate} />
      ) : bookingOnlyRoute ? (
        <Suspense fallback={<Notice>Loading booking…</Notice>}>
          <ServicePublicPanel
            items={bookableItems}
            currency={settings?.currency || 'IRT'}
            manageToken={manageToken}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isStoreRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری فروشگاه...' : 'Loading storefront...'}</Notice>}>
          <StorePublicPanel
            currency={settings?.currency || 'IRT'}
            trackCodeParam={storeTrackCode}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isMenuRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری منو...' : 'Loading menu...'}</Notice>}>
          <CafePublicPanel trackCodeParam={menuTrackCode} tableIdParam={tableParam || undefined} onNavigate={navigate} />
        </Suspense>
      ) : (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'start' }}>
        <div style={{ flex: '999 1 480px', minWidth: 0, display: 'grid', gap: 20 }}>
          {/* Cafe Menu Section */}
          {(() => {
            const enabledModules = parseEnabledModules(settings?.enabled_modules_json);
            const cafeConfig = parseCafeModuleConfig(settings?.module_configs_json);
            const menuSection = cafeConfig.publicSections.find((s) => s.id === 'menu');
            const showCafeMenu = menuItems.length > 0 && enabledModules.includes('cafe') && (menuSection ? menuSection.enabled : true);
            if (!showCafeMenu) return null;
            return (
            <Card title="Menu" subtitle={`${categories.length} categories`} action={<UtensilsCrossed width={18} height={18} />}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {menuItems.map((item) => (
                  <div key={item.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{item.name}</strong>
                      <Badge>{formatMoney(item.base_price, { currency: settings?.currency, locale })}</Badge>
                    </div>
                    {item.description && <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>{item.description}</p>}
                    <Button variant="primary" size="sm" onClick={() => addToCart(item)}>Add to Order</Button>
                  </div>
                ))}
              </div>
            </Card>
            );
          })()}

          {/* Store Product Gallery */}
          {storeItems.length > 0 && (
            <Card title="Storefront" subtitle="Variant-ready retail & merch" action={<ShoppingBag width={18} height={18} />}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {storeItems.map((item) => (
                  <div key={item.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                    {item.image_url && <img src={item.image_url} alt={item.name} style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 8 }} />}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{item.name}</strong>
                      <Badge tone="accent">{formatMoney(item.base_price, { currency: settings?.currency, locale })}</Badge>
                    </div>
                    {item.description && <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>{item.description}</p>}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 12, opacity: 0.7 }}>{item.is_in_stock ? 'In Stock' : 'Sold Out'}</span>
                      <Button variant="primary" size="sm" disabled={!item.is_in_stock} onClick={() => addToCart(item)}>Add to Cart</Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Book: Service module panel */}
          {bookableItems.length > 0 && (
            <Suspense fallback={<Notice>Loading booking…</Notice>}>
              <ServicePublicPanel
                items={bookableItems}
                currency={settings?.currency || 'IRT'}
                onNavigate={navigate}
              />
            </Suspense>
          )}

          {items.length === 0 && (
            <Card title="Catalog" subtitle="Ready for products, menu items, services & classes" action={<Sparkles width={18} height={18} />}>
              <p style={{ margin: 0, opacity: 0.75 }}>No catalog items yet. Add items from your Admin dashboard.</p>
            </Card>
          )}
        </div>

        {/* Unified Slide-Over / Sidebar Cart & Checkout */}
        <div style={{ flex: '1 1 300px', minWidth: 0, alignSelf: 'start' }}>
        <Card title="Your Cart" subtitle={`${cart.reduce((s, c) => s + c.quantity, 0)} item(s)`} action={<ShoppingBag width={18} height={18} />}>
          <form onSubmit={(e) => void submitOrder(e)} style={{ display: 'grid', gap: 12 }}>
            {cart.map((c) => (
              <div key={c.item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
                <span>{c.quantity}× {c.item.name}</span>
                <span>{formatMoney(c.item.base_price * c.quantity, { currency: settings?.currency, locale })}</span>
              </div>
            ))}

            {freeThreshold !== null && needsShipping && (
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(16,185,129,0.08)', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                {subtotal >= freeThreshold ? <CheckCircle2 width={16} height={16} /> : <Truck width={16} height={16} />}
                <span>
                  {subtotal >= freeThreshold
                    ? 'Free shipping unlocked!'
                    : `Add ${formatMoney(freeThreshold - subtotal, { currency: settings?.currency, locale })} more for free shipping`}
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
                    <option key={z.id} value={z.id}>{z.name} ({formatMoney(Number(z.flat_rate || 0), { currency: settings?.currency, locale })})</option>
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
                  <span>{formatMoney(shippingFee, { currency: settings?.currency, locale })}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Total</span>
                <span>{formatMoney(grandTotal, { currency: settings?.currency, locale })}</span>
              </div>
            </div>
            <Button variant="primary" type="submit" disabled={cart.length === 0}>Place Order</Button>
          </form>
        </Card>
        </div>
      </div>
      )}
    </div>
  );
}
