import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  CategoryRail,
  CheckoutSheet,
  Field,
  Input,
  Notice,
  PromotionsStrip,
  Select,
  StorefrontHero,
  StorefrontItemCard,
  StorefrontShell,
  StickyCartBar,
  formatMoney,
  formatNumber,
  useLocale,
} from '@chth/ui';
import type { BusinessSettings, CatalogCategory, CatalogItem, PaymentProviderId } from '@chth/types';
import { Clock, MapPin, Moon, Phone, Star, Sun } from 'lucide-react';
import { apiJson } from '../../offline.ts';
import { parseCafeModuleConfig, parseEnabledModules } from '../../cafeConfig.ts';
import { BRANDING_COPY, formatDigits, resolveBrandingLang, SATURDAY_FIRST_WEEKDAYS, WEEKDAY_LABELS } from '../../branding/i18n.ts';
import { brandingRepo, type BrandingBundle } from '../../branding/repo.ts';
import { PublicBrandingPages, type PublicBrandingPageKind } from '../../branding/PublicBrandingPages.tsx';

const ServicePublicPanel = lazy(() => import('@chth/module-service/web/public'));
const StorePublicPanel = lazy(() => import('@chth/module-store/web/public'));
const CafePublicPanel = lazy(() => import('@chth/module-cafe/web/public'));
const GymPublicPanel = lazy(() => import('@chth/module-gym/web/public'));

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
  const [promotions, setPromotions] = useState<Record<string, any>[]>([]);
  const [branding, setBranding] = useState<BrandingBundle | null>(null);
  const [reviews, setReviews] = useState<Record<string, any>[]>([]);
  const [selectedCafeCat, setSelectedCafeCat] = useState('all');

  const [shippingZones, setShippingZones] = useState<Record<string, any>[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProviderId>('zarinpal');
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number }[]>([]);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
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
    void apiJson<{ data: Record<string, any>[] }>('/api/promotions')
      .then((res) => setPromotions(res.data ?? []))
      .catch(() => {});
    void brandingRepo.fetchPublic(lang).then(setBranding).catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/cafe/reviews')
      .then((res) => setReviews(res.data ?? []))
      .catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/store/shipping-zones')
      .then((res) => {
        const zones = res.data ?? [];
        setShippingZones(zones);
        if (zones[0]?.id) setSelectedZoneId(zones[0].id);
      })
      .catch(() => {});
  }, [lang]);

  const addToCart = (item: CatalogItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { item, quantity: 1 }];
    });
  };

  const cartCount = cart.reduce((sum, c) => sum + c.quantity, 0);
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
        customer_name: customerName || (lang === 'fa' ? 'مهمان' : 'Guest'),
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

    setOrderDone(
      lang === 'fa'
        ? `سفارش ${res.data.order_number} با موفقیت ثبت شد!`
        : `Order ${res.data.order_number} received!`,
    );
    setCart([]);
    setCheckoutOpen(false);
  };

  const currency = settings?.currency || 'IRT';
  const money = (v: number) => formatMoney(Number(v || 0), { currency, locale });
  const businessName = settings?.business_name || (lang === 'fa' ? 'کافه نمونه' : 'Sample Cafe');

  const menuItems = items.filter((i) => i.item_type === 'menu_item' && i.is_active !== 0);
  const storeItems = items.filter((i) => i.item_type === 'physical' && i.is_active !== 0);
  const bookableItems = items.filter((i) => (i.item_type === 'service' || i.item_type === 'bookable') && i.is_active !== 0);

  const cafeCatIds = new Set(menuItems.map((i) => i.category_id));
  const cafeCategories = categories.filter((c) => c.is_private === 0 && cafeCatIds.has(c.id));
  const visibleCafeItems = selectedCafeCat === 'all' ? menuItems : menuItems.filter((i) => i.category_id === selectedCafeCat);

  const enabledModules = parseEnabledModules(settings?.enabled_modules_json);
  const cafeConfig = parseCafeModuleConfig(settings?.module_configs_json);

  const isMenuRoute = pathname === '/menu' || pathname.startsWith('/menu/');
  const menuTrackMatch = pathname.match(/^\/menu\/track\/([^/]+)/);
  const menuTrackCode = menuTrackMatch ? decodeURIComponent(menuTrackMatch[1]!) : undefined;
  const isStoreRoute = pathname === '/store' || pathname.startsWith('/store/');
  const storeTrackMatch = pathname.match(/^\/store\/track\/([^/]+)/);
  const storeTrackCode = storeTrackMatch ? decodeURIComponent(storeTrackMatch[1]!) : undefined;
  const isGymRoute = pathname === '/gym' || pathname.startsWith('/gym/');
  const gymSharedMatch = pathname.match(/^\/gym\/shared\/([^/]+)/);
  const gymSharedToken = gymSharedMatch ? decodeURIComponent(gymSharedMatch[1]!) : undefined;
  const manageMatch = pathname.match(/^\/book\/manage\/([^/]+)$/);
  const manageToken = manageMatch ? decodeURIComponent(manageMatch[1]!) : undefined;
  const bookingOnlyRoute = pathname === '/book' || Boolean(manageToken);
  const brandingPage = brandingPageOf(pathname);

  const navLinks = [
    { path: '/', label: bt.navHome, active: pathname === '/' },
    { path: '/menu', label: lang === 'fa' ? 'منو' : 'Menu', active: isMenuRoute },
    { path: '/about', label: bt.navAbout, active: pathname === '/about' },
    { path: '/contact', label: bt.navContact, active: pathname === '/contact' },
    { path: '/feedback', label: bt.navFeedback, active: pathname === '/feedback' },
    { path: '/partnership', label: bt.navPartnership, active: pathname === '/partnership' },
    ...(enabledModules.includes('gym') ? [{ path: '/gym', label: lang === 'fa' ? 'باشگاه' : 'Gym', active: isGymRoute }] : []),
    ...(enabledModules.includes('service') ? [{ path: '/book', label: lang === 'fa' ? 'رزرو نوبت' : 'Book', active: bookingOnlyRoute }] : []),
    ...(enabledModules.includes('store') ? [{ path: '/store', label: lang === 'fa' ? 'فروشگاه' : 'Store', active: isStoreRoute }] : []),
  ];

  const renderCafeSection = (id: string) => {
    if (!enabledModules.includes('cafe')) return null;
    if (id === 'hero') {
      return (
        <StorefrontHero
          key="hero"
          businessName={businessName}
          eyebrow={settings?.city || (lang === 'fa' ? 'منوی آنلاین' : 'Online Menu')}
          tagline={settings?.tagline || undefined}
          shoutOut={settings?.shout_out || undefined}
          logoUrl={settings?.logo_url || undefined}
          extraMeta={tableParam ? <Badge tone="positive">{lang === 'fa' ? `میز ${tableParam}` : `Table ${tableParam}`}</Badge> : undefined}
          actions={
            <button type="button" className="sf-pill-btn sf-pill-btn--primary" onClick={() => navigate('/menu')}>
              {lang === 'fa' ? 'مشاهده منوی کامل' : 'Browse full menu'}
            </button>
          }
        />
      );
    }
    if (id === 'promos' && promotions.length > 0) {
      return (
        <PromotionsStrip
          key="promos"
          promos={promotions.map((p) => ({
            id: String(p.id),
            title: String(p.name),
            badge: p.kind === 'fixed' ? money(Number(p.value || 0)) : `${formatNumber(Number(p.value || 0), locale)}%`,
          }))}
        />
      );
    }
    if (id === 'menu' && menuItems.length > 0) {
      return (
        <div key="menu" style={{ display: 'grid', gap: 14 }}>
          <CategoryRail
            categories={cafeCategories.map((c) => ({ id: c.id, name: c.name }))}
            selectedId={selectedCafeCat}
            allLabel={lang === 'fa' ? 'همه دسته‌ها' : 'All'}
            onSelect={setSelectedCafeCat}
          />
          <div className="sf-grid">
            {visibleCafeItems.map((item) => (
              <StorefrontItemCard
                key={item.id}
                name={item.name}
                description={item.description || undefined}
                imageUrl={item.image_url || undefined}
                priceLabel={money(item.base_price)}
                badge={item.badge || undefined}
                soldOut={!item.is_in_stock}
                soldOutLabel={lang === 'fa' ? 'ناموجود' : 'Sold out'}
                addLabel={lang === 'fa' ? 'افزودن' : 'Add'}
                onAdd={() => addToCart(item)}
              />
            ))}
          </div>
        </div>
      );
    }
    if (id === 'hours' && branding?.hours && branding.hours.length > 0) {
      const hoursMap = new Map(branding.hours.map((h) => [h.weekday, h]));
      return (
        <section key="hours" className="sf-section">
          <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Clock width={18} height={18} /> {lang === 'fa' ? 'ساعات کاری' : 'Opening Hours'}
          </h2>
          <div style={{ display: 'grid', gap: 6 }}>
            {SATURDAY_FIRST_WEEKDAYS.map((wd) => {
              const h = hoursMap.get(wd);
              if (!h) return null;
              return (
                <div key={wd} style={{ display: 'flex', justifyContent: 'space-between', paddingBlock: 4, borderBlockEnd: '1px solid var(--sf-rule)', fontSize: 14 }}>
                  <strong>{WEEKDAY_LABELS[wd]?.[lang] ?? ''}</strong>
                  <span dir="ltr">
                    {Number(h.is_closed) ? (lang === 'fa' ? 'تعطیل' : 'Closed') : formatDigits(`${h.open_time} – ${h.close_time}`, lang)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      );
    }
    if (id === 'about' && (branding?.profile?.about_fa || branding?.profile?.about_en || branding?.profile?.story_fa || branding?.profile?.story_en)) {
      const aboutText = lang === 'fa'
        ? (branding.profile.about_fa || branding.profile.story_fa || branding.profile.about_en)
        : (branding.profile.about_en || branding.profile.story_en || branding.profile.about_fa);
      return (
        <section key="about" className="sf-section">
          <h2>{bt.navAbout}</h2>
          <p style={{ margin: 0, lineHeight: 1.75, color: 'var(--sf-muted)' }}>{aboutText}</p>
          <div>
            <button type="button" className="sf-pill-btn" onClick={() => navigate('/about')}>
              {lang === 'fa' ? 'بیشتر بخوانید' : 'Read more'}
            </button>
          </div>
        </section>
      );
    }
    if (id === 'contact' && (settings?.contact_phone || settings?.address)) {
      return (
        <section key="contact" className="sf-section">
          <h2>{bt.navContact}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 14, color: 'var(--sf-muted)' }}>
            {settings?.contact_phone && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} dir="ltr">
                <Phone width={15} height={15} /> {settings.contact_phone}
              </span>
            )}
            {settings?.address && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MapPin width={15} height={15} /> {settings.address}
              </span>
            )}
          </div>
        </section>
      );
    }
    if (id === 'reviews' && reviews.length > 0) {
      return (
        <section key="reviews" className="sf-section">
          <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Star width={18} height={18} /> {lang === 'fa' ? 'نظرات مشتریان' : 'Guest Reviews'}
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {reviews.slice(0, 6).map((rv) => (
              <div key={String(rv.id)} style={{ padding: 12, borderRadius: 14, background: 'var(--sf-surface-soft)', display: 'grid', gap: 4 }}>
                <strong>{rv.customer_name} · {'★'.repeat(Number(rv.rating || 5))}</strong>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--sf-muted)' }}>{rv.comment}</p>
              </div>
            ))}
          </div>
        </section>
      );
    }
    return null;
  };

  return (
    <StorefrontShell
      businessName={businessName}
      logoUrl={settings?.logo_url}
      nav={navLinks}
      onNavigate={navigate}
      controls={
        <>
          <a href="/api/auth/chth/start" className="sf-nav-link" style={{ color: 'var(--sf-accent)' }}>
            {lang === 'fa' ? 'ورود با CHTH ID' : 'CHTH ID'}
          </a>
          <a href={surfaceUrl('daily')} className="sf-nav-link">{lang === 'fa' ? 'پیشخوان' : 'Daily'}</a>
          <a href={surfaceUrl('admin')} className="sf-nav-link">{lang === 'fa' ? 'مدیریت' : 'Admin'}</a>
          <button type="button" className="sf-pill-btn" onClick={() => setLocale(locale === 'fa' ? 'en' : 'fa')}>
            {locale === 'fa' ? 'EN' : 'فا'}
          </button>
          <button type="button" className="sf-pill-btn" aria-label="Theme" onClick={onToggleTheme}>
            {theme === 'dark' ? <Sun width={15} height={15} /> : <Moon width={15} height={15} />}
          </button>
        </>
      }
    >
      {orderDone && <Notice tone="success">{orderDone}</Notice>}

      {brandingPage ? (
        <div className="sf-section">
          <PublicBrandingPages page={brandingPage} settings={settings} onNavigate={navigate} />
        </div>
      ) : bookingOnlyRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری...' : 'Loading booking…'}</Notice>}>
          <ServicePublicPanel
            items={bookableItems}
            currency={currency}
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            manageToken={manageToken}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isStoreRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری فروشگاه...' : 'Loading storefront...'}</Notice>}>
          <StorePublicPanel
            currency={currency}
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            trackCodeParam={storeTrackCode}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isGymRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری باشگاه...' : 'Loading gym...'}</Notice>}>
          <GymPublicPanel
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            sharedToken={gymSharedToken}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isMenuRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری منو...' : 'Loading menu...'}</Notice>}>
          <CafePublicPanel trackCodeParam={menuTrackCode} tableIdParam={tableParam || undefined} onNavigate={navigate} />
        </Suspense>
      ) : (
        <>
          {enabledModules.includes('gym') && !enabledModules.includes('cafe') && (
            <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری باشگاه...' : 'Loading gym...'}</Notice>}>
              <GymPublicPanel
                businessName={businessName}
                tagline={settings?.tagline || undefined}
                logoUrl={settings?.logo_url || undefined}
                onNavigate={navigate}
              />
            </Suspense>
          )}

          {cafeConfig.publicSections
            .filter((sec) => sec.enabled)
            .map((sec) => renderCafeSection(sec.id))}

          {enabledModules.includes('store') && storeItems.length > 0 && (
            <section className="sf-section">
              <h2>{lang === 'fa' ? 'فروشگاه' : 'Storefront'}</h2>
              <div className="sf-grid">
                {storeItems.map((item) => (
                  <StorefrontItemCard
                    key={item.id}
                    name={item.name}
                    description={item.description || undefined}
                    imageUrl={item.image_url || undefined}
                    priceLabel={money(item.base_price)}
                    soldOut={!item.is_in_stock}
                    soldOutLabel={lang === 'fa' ? 'ناموجود' : 'Sold out'}
                    addLabel={lang === 'fa' ? 'افزودن' : 'Add'}
                    onAdd={() => addToCart(item)}
                  />
                ))}
              </div>
            </section>
          )}

          {enabledModules.includes('service') && bookableItems.length > 0 && (
            <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری...' : 'Loading booking…'}</Notice>}>
              <ServicePublicPanel
                items={bookableItems}
                currency={currency}
                onNavigate={navigate}
              />
            </Suspense>
          )}

          {items.length === 0 && !cafeConfig.publicSections.some((s) => s.id === 'hero' && s.enabled) && (
            <section className="sf-section">
              <h2>{businessName}</h2>
              <p style={{ margin: 0, color: 'var(--sf-muted)' }}>
                {lang === 'fa' ? 'هنوز آیتمی ثبت نشده است. از پنل مدیریت اضافه کنید.' : 'No catalog items yet. Add items from your Admin dashboard.'}
              </p>
            </section>
          )}

          {cartCount > 0 && (
            <StickyCartBar
              countLabel={formatNumber(cartCount, locale)}
              label={lang === 'fa' ? 'مشاهده سبد و ثبت سفارش' : 'View cart & checkout'}
              totalLabel={money(grandTotal)}
              onClick={() => setCheckoutOpen(true)}
            />
          )}

          <CheckoutSheet
            open={checkoutOpen}
            onClose={() => setCheckoutOpen(false)}
            title={lang === 'fa' ? 'سبد خرید و ثبت سفارش' : 'Your Cart'}
          >
            <form onSubmit={(e) => void submitOrder(e)} style={{ display: 'grid', gap: 12 }}>
              {cart.map((c) => (
                <div key={c.item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, paddingBlock: 6, borderBlockEnd: '1px solid var(--sf-rule)' }}>
                  <span>{formatNumber(c.quantity, locale)}× {c.item.name}</span>
                  <span>{money(c.item.base_price * c.quantity)}</span>
                </div>
              ))}
              <Field label={lang === 'fa' ? 'نام شما' : 'Your Name'}>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              </Field>
              <Field label={lang === 'fa' ? 'یادداشت یا نشانی' : 'Notes / Address'}>
                <Input value={guestNote} onChange={(e) => setGuestNote(e.target.value)} />
              </Field>
              {needsShipping && shippingZones.length > 0 && (
                <Field label={lang === 'fa' ? 'محدوده ارسال' : 'Shipping Zone'}>
                  <Select value={selectedZoneId} onChange={(e) => setSelectedZoneId(e.target.value)}>
                    {shippingZones.map((z) => (
                      <option key={z.id} value={z.id}>{z.name} ({money(Number(z.flat_rate || 0))})</option>
                    ))}
                  </Select>
                </Field>
              )}
              {needsShipping && (
                <Field label={lang === 'fa' ? 'درگاه پرداخت' : 'Payment Gateway'}>
                  <Select value={paymentProvider} onChange={(e) => setPaymentProvider(e.target.value as PaymentProviderId)}>
                    <option value="zarinpal">Zarinpal</option>
                    <option value="stripe">Stripe</option>
                  </Select>
                </Field>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 16 }}>
                <span>{lang === 'fa' ? 'جمع کل' : 'Total'}</span>
                <span>{money(grandTotal)}</span>
              </div>
              <Button variant="primary" type="submit" disabled={!cart.length}>
                {lang === 'fa' ? 'ثبت سفارش' : 'Place Order'}
              </Button>
            </form>
          </CheckoutSheet>
        </>
      )}
    </StorefrontShell>
  );
}
