import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  CartLineItem,
  CartSummary,
  CatalogItemCard,
  CatalogItemDrawer,
  CategoryRail,
  CheckoutSheet,
  Dialog,
  EmptyState,
  Field,
  Input,
  Notice,
  OrderTrackingView,
  PromotionsStrip,
  ChthSelect,
  StorefrontHero,
  StorefrontShell,
  StickyCartBar,
  formatMoney,
  formatNumber,
  useLocale,
  CAFE_CART_KEY,
  HOME_CART_KEY,
  STORE_CART_KEY,
  readStoredJson,
  subscribePublicCart,
  writeStoredJson,
  HeroUiButton,
  PickupTimeSelector,
  PublicEventsSection,
  PublicFilterChips,
  SpinReelCard,
  buildPickupSlots,
  buildPublicNavItems,
  matchesPublicMenuFilters,
  parseItemAttributes,
  pickupAtIso,
  publicCopyFor,
  localizePublicTag,
  useSavedItems,
  type PublicMenuFilters,
} from '@chth/ui';
import type { BusinessSettings, CatalogCategory, CatalogItem, PaymentProviderId } from '@chth/types';
import { Clock, MapPin, Phone, Search, Star } from 'lucide-react';
import { apiJson } from '../../offline.ts';
import {
  parseEnabledModules,
  parseTenantModuleLayout,
  type TenantBlockInstance,
  type TenantModuleLayout,
  type VerticalModuleId,
} from '../../../shared/moduleLayout.ts';
import { BRANDING_COPY, formatDigits, resolveBrandingLang, SATURDAY_FIRST_WEEKDAYS, WEEKDAY_LABELS } from '../../branding/i18n.ts';
import { brandingRepo, type BrandingBundle } from '../../branding/repo.ts';
import { PublicBrandingPages, type PublicBrandingPageKind } from '../../branding/PublicBrandingPages.tsx';
import { TenantLogin } from '../TenantLogin.tsx';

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

function computeIsOpen(hours: BrandingBundle['hours'] | undefined): boolean | undefined {
  if (!hours || hours.length === 0) return undefined;
  const now = new Date();
  const weekday = now.getDay();
  const today = hours.find((h) => Number(h.weekday) === weekday);
  if (!today) return undefined;
  if (Number(today.is_closed)) return false;
  const [oh, om] = String(today.open_time || '00:00').split(':').map(Number);
  const [ch, cm] = String(today.close_time || '23:59').split(':').map(Number);
  const cur = now.getHours() * 60 + now.getMinutes();
  const openM = (oh || 0) * 60 + (om || 0);
  const closeM = (ch || 23) * 60 + (cm || 59);
  if (closeM < openM) return cur >= openM || cur <= closeM;
  return cur >= openM && cur <= closeM;
}

export default function PublicSurface({
  settings,
}: {
  settings: BusinessSettings | null;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}) {
  const { locale } = useLocale();
  const lang = resolveBrandingLang(locale);
  const bt = BRANDING_COPY[lang];
  const [pathname, setPathname] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [promotions, setPromotions] = useState<Record<string, any>[]>([]);
  const [branding, setBranding] = useState<BrandingBundle | null>(null);
  const [reviews, setReviews] = useState<Record<string, any>[]>([]);
  const [classSessions, setClassSessions] = useState<Record<string, any>[]>([]);
  const [selectedCafeCat, setSelectedCafeCat] = useState('all');
  const [draftPreview, setDraftPreview] = useState<{
    layout: TenantModuleLayout;
    enabledModules: VerticalModuleId[] | null;
  } | null>(null);

  const [shippingZones, setShippingZones] = useState<Record<string, any>[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProviderId>('zarinpal');
  const [cart, setCart] = useState<{ item: CatalogItem; quantity: number; note?: string }[]>(() => readStoredJson(HOME_CART_KEY, []));
  const [storeCart, setStoreCart] = useState<Record<string, any>[]>(() => readStoredJson(STORE_CART_KEY, []));
  const [cafeCart, setCafeCart] = useState<Record<string, any>[]>(() => readStoredJson(CAFE_CART_KEY, []));
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [session, setSession] = useState<{
    authenticated: boolean;
    actorId?: string | null;
    role?: string | null;
    surfaces?: string[];
    access?: { daily: boolean; admin: boolean };
  } | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [orderDone, setOrderDone] = useState<string | null>(null);

  // Interactive CatalogItemDrawer state for home cards
  const [activeHomeItem, setActiveHomeItem] = useState<CatalogItem | null>(null);
  const [homeDetailQty, setHomeDetailQty] = useState(1);
  const [homeDetailNote, setHomeDetailNote] = useState('');
  const savedItems = useSavedItems();
  const [menuFilters, setMenuFilters] = useState<PublicMenuFilters>({});
  const [pickupSlot, setPickupSlot] = useState('');

  // Unified /track lookup state
  const [trackCodeInput, setTrackCodeInput] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackResult, setTrackResult] = useState<{
    kind: 'cafe' | 'store';
    code: string;
    status: string;
    items: { key: string; name: string; qty: number; total: number }[];
    totalAmount: number;
  } | null>(null);

  const previewParam =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('preview') : null;
  const tableParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('table') : null;

  const navigate = (nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath + window.location.search);
    }
    setPathname(nextPath);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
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
    void apiJson<{
      authenticated: boolean;
      actorId?: string | null;
      role?: string | null;
      surfaces?: string[];
      access?: { daily: boolean; admin: boolean };
    }>('/api/auth/session')
      .then(setSession)
      .catch(() => setSession({ authenticated: false, access: { daily: false, admin: false } }));
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/cafe/reviews')
      .then((res) => setReviews(res.data ?? []))
      .catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/service/classes/sessions')
      .then((res) => setClassSessions(res.data ?? []))
      .catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/store/shipping-zones')
      .then((res) => {
        const zones = res.data ?? [];
        setShippingZones(zones);
        if (zones[0]?.id) setSelectedZoneId(zones[0].id);
      })
      .catch(() => {});
    if (previewParam === 'draft') {
      void fetch('/api/modules/layout', {
        headers: { 'X-CHTH-Surface': 'admin' },
        credentials: 'same-origin',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json: any) => {
          if (json?.data?.draft?.layout) {
            setDraftPreview(json.data.draft);
          }
        })
        .catch(() => {});
    }
  }, [lang, previewParam]);

  const addToCart = (item: CatalogItem, quantity = 1, note = '') => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) {
        return prev.map((c, i) =>
          i === idx ? { ...c, quantity: c.quantity + quantity, note: note || c.note } : c,
        );
      }
      return [...prev, { item, quantity, note }];
    });
  };

  const cartQty = (itemId: string) => cart.find((c) => c.item.id === itemId)?.quantity ?? 0;

  const setCartQty = (item: CatalogItem, next: number) => {
    setCart((prev) => {
      if (next <= 0) return prev.filter((c) => c.item.id !== item.id);
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx < 0) return [...prev, { item, quantity: next }];
      return prev.map((c, i) => (i === idx ? { ...c, quantity: next } : c));
    });
  };

  const openHomeDetail = (item: CatalogItem) => {
    setActiveHomeItem(item);
    setHomeDetailQty(1);
    setHomeDetailNote('');
  };

  const runUnifiedTrack = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setTrackLoading(true);
    setTrackError(null);
    setTrackResult(null);
    try {
      const cafeRes = await fetch(`/api/modules/cafe/orders/track/${encodeURIComponent(code)}`);
      if (cafeRes.ok) {
        const json = (await cafeRes.json()) as {
          order?: Record<string, any>;
          items?: Record<string, any>[];
        };
        if (json.order) {
          setTrackResult({
            kind: 'cafe',
            code: String(json.order.tracking_code || code),
            status: String(json.order.status || 'open'),
            items: (json.items ?? []).map((it) => ({
              key: String(it.id),
              name: String(it.item_name || ''),
              qty: Number(it.quantity || 1),
              total: Number(it.item_total || 0),
            })),
            totalAmount: Number(json.order.total_amount || 0),
          });
          return;
        }
      }
      const storeRes = await fetch(`/api/modules/store/track/${encodeURIComponent(code)}`);
      if (storeRes.ok) {
        const json = (await storeRes.json()) as {
          order?: Record<string, any>;
          items?: Record<string, any>[];
        };
        if (json.order) {
          setTrackResult({
            kind: 'store',
            code: String(json.order.tracking_code || code),
            status: String(json.order.fulfillment_status || json.order.status || 'open'),
            items: (json.items ?? []).map((it) => ({
              key: String(it.id),
              name: String(it.item_name || ''),
              qty: Number(it.quantity || 1),
              total: Number(it.item_total || 0),
            })),
            totalAmount: Number(json.order.total_amount || 0),
          });
          return;
        }
      }
      setTrackError(
        lang === 'fa'
          ? 'سفارشی با این کد پیگیری پیدا نشد.'
          : 'No order found with this tracking code.',
      );
    } catch {
      setTrackError(
        lang === 'fa'
          ? 'خطا در دریافت وضعیت سفارش. دوباره تلاش کنید.'
          : 'Could not look up order status. Please try again.',
      );
    } finally {
      setTrackLoading(false);
    }
  };

  useEffect(() => {
    writeStoredJson(HOME_CART_KEY, cart);
  }, [cart]);

  useEffect(() => subscribePublicCart(() => {
    setStoreCart(readStoredJson(STORE_CART_KEY, []));
    setCafeCart(readStoredJson(CAFE_CART_KEY, []));
  }), []);

  const homeCartCount = cart.reduce((sum, c) => sum + c.quantity, 0);
  const storeCartCount = storeCart.reduce((sum, c) => sum + Number(c.quantity || 0), 0);
  const cafeCartCount = cafeCart.reduce((sum, c) => sum + Number(c.quantity || 0), 0);
  const cartCount = homeCartCount + storeCartCount + cafeCartCount;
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
    const combinedNote = [guestNote.trim(), ...cart.map((c) => c.note).filter(Boolean)].filter(Boolean).join(' · ');
    const res = await apiJson<{ data: { id: string; order_number: string } }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        customer_name: customerName || (lang === 'fa' ? 'مهمان' : 'Guest'),
        table_id: tableParam,
        guest_note: combinedNote,
        order_type: isCafe ? (tableParam ? 'dine_in' : 'pickup') : 'shipping',
        pickup_at: isCafe && pickupSlot ? pickupAtIso(pickupSlot) : null,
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
          recipient: { name: customerName || 'Guest', note: combinedNote },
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
  const isOpenNow = useMemo(() => computeIsOpen(branding?.hours), [branding?.hours]);
  const todayWeekday = new Date().getDay();

  const menuItems = items.filter((i) => i.item_type === 'menu_item' && i.is_active !== 0);
  const storeItems = items.filter((i) => i.item_type === 'physical' && i.is_active !== 0);
  const bookableItems = items.filter((i) => (i.item_type === 'service' || i.item_type === 'bookable') && i.is_active !== 0);

  const cafeCatIds = new Set(menuItems.map((i) => i.category_id));
  const cafeCategories = categories.filter((c) => c.is_private === 0 && cafeCatIds.has(c.id));
  const visibleCafeItems = (selectedCafeCat === 'all' ? menuItems : menuItems.filter((i) => i.category_id === selectedCafeCat)).filter((item) =>
    matchesPublicMenuFilters(
      {
        id: item.id,
        name: item.name,
        description: item.description,
        badge: item.badge,
        isInStock: Boolean(item.is_in_stock),
        attributesJson: item.attributes_json,
        categoryIcon: categories.find((c) => c.id === item.category_id)?.icon,
      },
      { ...menuFilters, savedIds: savedItems.ids },
    ),
  );
  const copy = publicCopyFor(lang);
  const pickupSlots = buildPickupSlots(branding?.hours);

  const enabledModules = draftPreview?.enabledModules ?? parseEnabledModules(settings?.enabled_modules_json);
  const layout = draftPreview?.layout ?? parseTenantModuleLayout(settings?.module_configs_json);
  const heroEnabled = layout.publicBlocks.some((b) => b.id === 'hero' && b.enabled);

  const isMenuRoute = pathname === '/menu' || pathname.startsWith('/menu/');
  const menuTrackMatch = pathname.match(/^\/menu\/track\/([^/]+)/);
  const menuTrackCode = menuTrackMatch ? decodeURIComponent(menuTrackMatch[1]!) : undefined;
  const isStoreRoute = pathname === '/store' || pathname.startsWith('/store/');
  const storeTrackMatch = pathname.match(/^\/store\/track\/([^/]+)/);
  const storeTrackCode = storeTrackMatch ? decodeURIComponent(storeTrackMatch[1]!) : undefined;
  const isTrackRoute = pathname === '/track' || pathname.startsWith('/track/');
  const rootTrackMatch = pathname.match(/^\/track\/([^/]+)/);
  const rootTrackCode = rootTrackMatch ? decodeURIComponent(rootTrackMatch[1]!) : undefined;
  const isGymRoute = pathname === '/gym' || pathname.startsWith('/gym/');
  const gymSharedMatch = pathname.match(/^\/gym\/shared\/([^/]+)/);
  const gymSharedToken = gymSharedMatch ? decodeURIComponent(gymSharedMatch[1]!) : undefined;
  const manageMatch = pathname.match(/^\/book\/manage\/([^/]+)$/);
  const manageToken = manageMatch ? decodeURIComponent(manageMatch[1]!) : undefined;
  const bookingOnlyRoute = pathname === '/book' || Boolean(manageToken);
  const brandingPage = brandingPageOf(pathname);
  const isJournalRoute = pathname === '/journal' || pathname.startsWith('/journal/');
  const isLoginRoute = pathname === '/login';
  const isShopRoute = isStoreRoute || isMenuRoute || isGymRoute || bookingOnlyRoute;
  void isShopRoute;
  void isJournalRoute;

  useEffect(() => {
    if (isTrackRoute && rootTrackCode) {
      setTrackCodeInput(rootTrackCode);
      void runUnifiedTrack(rootTrackCode);
    }
  }, [isTrackRoute, rootTrackCode]);

  const navLinks = buildPublicNavItems(locale, pathname);

  const todayHour = branding?.hours?.find((h) => Number(h.weekday) === new Date().getDay());
  const hoursSummary = todayHour
    ? (Number(todayHour.is_closed)
      ? (lang === 'fa' ? 'امروز تعطیل است' : 'Closed today')
      : (lang === 'fa'
        ? `امروز ${formatDigits(`${todayHour.open_time} تا ${todayHour.close_time}`, lang)}`
        : `Today ${todayHour.open_time}–${todayHour.close_time}`))
    : undefined;
  const social = branding?.profile?.social ?? {};
  const socialLinks = [
    social.instagram ? { label: lang === 'fa' ? 'اینستاگرام' : 'Instagram', href: social.instagram.startsWith('http') ? social.instagram : `https://instagram.com/${social.instagram.replace(/^@/, '')}` } : null,
    social.telegram ? { label: lang === 'fa' ? 'تلگرام' : 'Telegram', href: social.telegram.startsWith('http') ? social.telegram : `https://t.me/${social.telegram.replace(/^@/, '')}` } : null,
    social.website ? { label: lang === 'fa' ? 'وب‌سایت' : 'Website', href: social.website } : null,
  ].filter((item): item is { label: string; href: string } => Boolean(item));
  const footerAddress = [settings?.address, settings?.city].filter(Boolean).join(lang === 'fa' ? '، ' : ', ');
  const mapQuery = encodeURIComponent(footerAddress);
  const searchHits = searchQuery.trim()
    ? items.filter((item) => item.is_active !== 0 && `${item.name} ${item.description || ''}`.toLowerCase().includes(searchQuery.trim().toLowerCase())).slice(0, 8)
    : [];

  const heroModuleActions = (): { path: string; label: string }[] => {
    const out: { path: string; label: string }[] = [];
    if (enabledModules.includes('cafe')) out.push({ path: '/menu', label: lang === 'fa' ? 'منوی کامل' : 'Browse menu' });
    if (enabledModules.includes('store')) out.push({ path: '/store', label: lang === 'fa' ? 'فروشگاه' : 'Visit store' });
    if (enabledModules.includes('service')) out.push({ path: '/book', label: lang === 'fa' ? 'رزرو نوبت' : 'Book now' });
    if (enabledModules.includes('gym')) out.push({ path: '/gym', label: lang === 'fa' ? 'باشگاه' : 'Explore gym' });
    if (out.length === 0) out.push({ path: '/about', label: bt.navAbout });
    return out;
  };

  const strSetting = (block: TenantBlockInstance, key: string): string => {
    const v = block.settings?.[key];
    return typeof v === 'string' ? v.trim() : '';
  };
  const numSetting = (block: TenantBlockInstance, key: string, fallback: number): number => {
    const v = block.settings?.[key];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
  };
  const boolSetting = (block: TenantBlockInstance, key: string, fallback: boolean): boolean => {
    const v = block.settings?.[key];
    return typeof v === 'boolean' ? v : fallback;
  };

  const renderSectionHead = (title: string, eyebrow?: string, action?: React.ReactNode) => (
    <div className="sf-section-head">
      <div className="sf-section-title-group">
        {eyebrow && <span className="sf-section-eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );

  const renderHomeBlock = (block: TenantBlockInstance, bandIndex: number): React.ReactNode => {
    const id = block.id;
    const heading = strSetting(block, 'heading');
    const isWarm = bandIndex % 2 === 1;
    const bandClass = isWarm ? 'sf-band sf-band--warm' : 'sf-band';
    const wrapBand = (node: React.ReactNode, bare = false) => {
      if (!node) return null;
      return (
        <div key={id} data-block-id={id} className={bare ? '' : bandClass} style={bare ? { display: 'grid', gap: 12, minInlineSize: 0 } : undefined}>
          {node}
        </div>
      );
    };

    if (id === 'hero') {
      const ctas = heroModuleActions();
      const firstCtaLabel = strSetting(block, 'ctaLabel') || ctas[0]!.label;
      const eyebrow = strSetting(block, 'eyebrow') || (lang === 'fa' ? 'خوش آمدید' : 'Neighborhood spot');
      const locationLabel = settings?.city || settings?.address || undefined;
      return wrapBand(
        <StorefrontHero
          businessName={businessName}
          eyebrow={eyebrow}
          locationLabel={locationLabel}
          tagline={settings?.tagline || undefined}
          logoUrl={settings?.logo_url || undefined}
          isOpen={isOpenNow}
          openLabel={lang === 'fa' ? 'همین حالا باز است' : 'Open now'}
          closedLabel={lang === 'fa' ? 'در حال حاضر بسته است' : 'Closed now'}
          extraMeta={tableParam ? <Badge tone="positive">{lang === 'fa' ? `میز ${formatDigits(tableParam, lang)}` : `Table ${tableParam}`}</Badge> : undefined}
          actions={
            <>
              {ctas.map((cta, idx) => (
                <HeroUiButton
                  key={cta.path}
                  size="sm"
                  variant={idx === 0 ? 'primary' : 'secondary'}
                  onPress={() => navigate(cta.path)}
                >
                  {idx === 0 ? firstCtaLabel : cta.label}
                </HeroUiButton>
              ))}
            </>
          }
        />,
        true,
      );
    }

    if (id === 'announcement') {
      const text = strSetting(block, 'text') || settings?.shout_out || '';
      if (!text) return null;
      return wrapBand(
        <Notice tone="accent">
          {heading ? <strong>{heading}: </strong> : null}
          {text}
        </Notice>,
        true,
      );
    }

    if (id === 'promos' && promotions.length > 0) {
      const maxItems = numSetting(block, 'maxItems', 12);
      return wrapBand(
        <>
          {heading && renderSectionHead(heading, lang === 'fa' ? 'پیشنهاد ویژه' : 'Specials')}
          <PromotionsStrip
            promos={promotions.slice(0, maxItems).map((p) => ({
              id: String(p.id),
              title: String(p.name),
              badge: p.kind === 'fixed' ? money(Number(p.value || 0)) : `${formatNumber(Number(p.value || 0), locale)}%`,
            }))}
          />
        </>,
        true,
      );
    }

    if (id === 'cafe.menu' && enabledModules.includes('cafe') && menuItems.length > 0) {
      const maxItems = numSetting(block, 'maxItems', 12);
      const showCategories = boolSetting(block, 'showCategories', true);
      const slice = visibleCafeItems.slice(0, maxItems);
      return wrapBand(
        <>
          {renderSectionHead(
            heading || (lang === 'fa' ? 'منوی کافه' : 'Cafe menu'),
            lang === 'fa' ? 'تازه‌دم و دست‌ساز' : 'Fresh daily',
            <HeroUiButton size="sm" variant="secondary" onPress={() => navigate('/menu')}>
              {lang === 'fa' ? 'مشاهده همه' : 'View all'}
            </HeroUiButton>,
          )}
          <SpinReelCard
            locale={lang}
            items={visibleCafeItems.map((item) => ({
              id: item.id,
              name: item.name,
              priceLabel: money(item.base_price),
              soldOut: !item.is_in_stock,
            }))}
            onOpenItem={(id) => {
              const item = menuItems.find((row) => row.id === id);
              if (item) openHomeDetail(item);
            }}
            onAddItem={(id) => {
              const item = menuItems.find((row) => row.id === id);
              if (item) addToCart(item);
            }}
          />
          <PublicFilterChips locale={lang} filters={menuFilters} onChange={setMenuFilters} />
          {showCategories && cafeCategories.length > 0 && (
            <CategoryRail
              categories={cafeCategories.map((c) => ({ id: c.id, name: c.name }))}
              selectedId={selectedCafeCat}
              allLabel={lang === 'fa' ? 'همه دسته‌ها' : 'All'}
              onSelect={setSelectedCafeCat}
            />
          )}
          <div className="sf-grid">
            {slice.map((item) => (
              <CatalogItemCard
                key={item.id}
                name={item.name}
                description={item.description || undefined}
                imageUrl={item.image_url || undefined}
                priceLabel={money(item.base_price)}
                badge={item.badge || undefined}
                soldOut={!item.is_in_stock}
                soldOutLabel={lang === 'fa' ? 'ناموجود' : 'Sold out'}
                addLabel={lang === 'fa' ? 'افزودن' : 'Add'}
                quantity={cartQty(item.id)}
                quantityLabel={formatNumber(cartQty(item.id), locale)}
                decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
                increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
                saved={savedItems.has(item.id)}
                saveLabel={copy.save}
                unsaveLabel={copy.unsave}
                onToggleSaved={() => savedItems.toggle(item.id)}
                onOpen={() => openHomeDetail(item)}
                onAdd={() => addToCart(item)}
                onQuantityChange={(next) => setCartQty(item, next)}
              />
            ))}
          </div>
        </>,
      );
    }

    if (id === 'gym.overview' && enabledModules.includes('gym')) {
      const showBmi = boolSetting(block, 'showBmi', true);
      const gymSections = layout.verticals.gym.filter((s) => !(heroEnabled && s.id === 'hero'));
      return wrapBand(
        <>
          {heading && renderSectionHead(heading, lang === 'fa' ? 'باشگاه' : 'Gym')}
          <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری باشگاه…' : 'Loading gym…'}</Notice>}>
            <GymPublicPanel
              businessName={businessName}
              tagline={settings?.tagline || undefined}
              logoUrl={settings?.logo_url || undefined}
              sections={gymSections}
              showBmi={showBmi}
              onNavigate={navigate}
            />
          </Suspense>
        </>,
      );
    }

    if (id === 'store.catalog' && enabledModules.includes('store') && storeItems.length > 0) {
      const maxItems = numSetting(block, 'maxItems', 12);
      return wrapBand(
        <>
          {renderSectionHead(
            heading || (lang === 'fa' ? 'فروشگاه' : 'Storefront'),
            lang === 'fa' ? 'گلچین محصولات' : 'Goods & beans',
            <button type="button" className="sf-pill-btn" onClick={() => navigate('/store')}>
              {lang === 'fa' ? 'مشاهده فروشگاه' : 'Open store'}
            </button>,
          )}
          <div className="sf-grid">
            {storeItems.slice(0, maxItems).map((item) => (
              <CatalogItemCard
                key={item.id}
                name={item.name}
                description={item.description || undefined}
                imageUrl={item.image_url || undefined}
                priceLabel={money(item.base_price)}
                badge={item.badge || undefined}
                fallbackKind="store"
                soldOut={!item.is_in_stock}
                soldOutLabel={lang === 'fa' ? 'ناموجود' : 'Sold out'}
                addLabel={lang === 'fa' ? 'افزودن' : 'Add'}
                quantity={cartQty(item.id)}
                quantityLabel={formatNumber(cartQty(item.id), locale)}
                decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
                increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
                saved={savedItems.has(item.id)}
                saveLabel={copy.save}
                unsaveLabel={copy.unsave}
                onToggleSaved={() => savedItems.toggle(item.id)}
                onOpen={() => openHomeDetail(item)}
                onAdd={() => addToCart(item)}
                onQuantityChange={(next) => setCartQty(item, next)}
              />
            ))}
          </div>
        </>,
      );
    }

    if (id === 'service.booking' && enabledModules.includes('service') && bookableItems.length > 0) {
      const defaultMode = strSetting(block, 'defaultMode') === 'classes' ? 'classes' : 'appointments';
      const serviceSections = layout.verticals.service.filter((s) => !(heroEnabled && s.id === 'hero'));
      return wrapBand(
        <>
          {heading && renderSectionHead(heading, lang === 'fa' ? 'نوبت‌دهی' : 'Booking')}
          <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری…' : 'Loading booking…'}</Notice>}>
            <ServicePublicPanel
              items={bookableItems}
              currency={currency}
              sections={serviceSections}
              defaultMode={defaultMode}
              onNavigate={navigate}
            />
          </Suspense>
        </>,
      );
    }

    if (id === 'hours' && branding?.hours && branding.hours.length > 0) {
      const hoursMap = new Map(branding.hours.map((h) => [h.weekday, h]));
      return wrapBand(
        <>
          {renderSectionHead(
            heading || (lang === 'fa' ? 'ساعات کاری' : 'Opening Hours'),
            lang === 'fa' ? 'برنامه هفته' : 'Weekly schedule',
            <Clock width={18} height={18} aria-hidden="true" />,
          )}
          <div className="sf-hours-list">
            {SATURDAY_FIRST_WEEKDAYS.map((wd) => {
              const h = hoursMap.get(wd);
              if (!h) return null;
              const isToday = wd === todayWeekday;
              return (
                <div key={wd} className={`sf-hours-row ${isToday ? 'is-today' : ''}`}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <strong>{WEEKDAY_LABELS[wd]?.[lang] ?? ''}</strong>
                    {isToday && <Badge tone="accent">{lang === 'fa' ? 'امروز' : 'Today'}</Badge>}
                  </span>
                  <span dir="ltr" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {Number(h.is_closed) ? (lang === 'fa' ? 'تعطیل' : 'Closed') : formatDigits(`${h.open_time} – ${h.close_time}`, lang)}
                  </span>
                </div>
              );
            })}
          </div>
        </>,
      );
    }

    if (id === 'about' && (branding?.profile?.about_fa || branding?.profile?.about_en || branding?.profile?.story_fa || branding?.profile?.story_en)) {
      const aboutText = lang === 'fa'
        ? (branding.profile.about_fa || branding.profile.story_fa || branding.profile.about_en)
        : (branding.profile.about_en || branding.profile.story_en || branding.profile.about_fa);
      return wrapBand(
        <>
          {renderSectionHead(
            heading || bt.navAbout,
            lang === 'fa' ? 'داستان ما' : 'Our story',
            <button type="button" className="sf-pill-btn" onClick={() => navigate('/about')}>
              {lang === 'fa' ? 'بیشتر بخوانید' : 'Read more'}
            </button>,
          )}
          <p style={{ margin: 0, lineHeight: 1.8, color: 'var(--sf-muted)', maxInlineSize: '68ch' }}>{aboutText}</p>
        </>,
      );
    }

    if (id === 'gallery') {
      const maxItems = numSetting(block, 'maxItems', 8);
      const photos = items.filter((i) => i.is_active !== 0 && i.image_url).slice(0, maxItems);
      if (photos.length === 0) return null;
      return wrapBand(
        <>
          {renderSectionHead(heading || (lang === 'fa' ? 'گالری تصاویر' : 'Gallery'), lang === 'fa' ? 'قاب‌هایی از اینجا' : 'From the counter')}
          <div className="sf-gallery-grid">
            {photos.map((p) => (
              <figure key={p.id} className="sf-gallery-frame">
                <img src={p.image_url!} alt={p.name} loading="lazy" width={320} height={320} />
                <figcaption>{p.name}</figcaption>
              </figure>
            ))}
          </div>
        </>,
      );
    }

    if (id === 'contact' && (settings?.contact_phone || settings?.address)) {
      const showMapLink = boolSetting(block, 'showMapLink', true);
      const mapQuery = encodeURIComponent([settings?.address, settings?.city].filter(Boolean).join(', '));
      return wrapBand(
        <>
          {renderSectionHead(
            heading || bt.navContact,
            lang === 'fa' ? 'سر بزنید' : 'Find us',
            showMapLink && mapQuery ? (
              <a
                href={`https://maps.google.com/?q=${mapQuery}`}
                target="_blank"
                rel="noopener noreferrer"
                className="sf-pill-btn"
                style={{ textDecoration: 'none' }}
              >
                {lang === 'fa' ? 'مشاهده روی نقشه' : 'Open map'}
              </a>
            ) : undefined,
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 14, color: 'var(--sf-muted)', alignItems: 'center' }}>
            {settings?.contact_phone && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--sf-ink)' }} dir="ltr">
                <Phone width={15} height={15} aria-hidden="true" /> {settings.contact_phone}
              </span>
            )}
            {settings?.address && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                <MapPin width={15} height={15} aria-hidden="true" /> {settings.address}
              </span>
            )}
          </div>
        </>,
      );
    }

    if (id === 'forms') {
      return wrapBand(
        <>
          {renderSectionHead(
            heading || (lang === 'fa' ? 'بازخورد و همکاری' : 'Feedback & partnership'),
            lang === 'fa' ? 'با ما در ارتباط باشید' : 'Say hello',
          )}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="sf-pill-btn sf-pill-btn--primary" onClick={() => navigate('/feedback')}>
              {bt.navFeedback}
            </button>
            <button type="button" className="sf-pill-btn" onClick={() => navigate('/partnership')}>
              {bt.navPartnership}
            </button>
          </div>
        </>,
      );
    }

    if (id === 'events') {
      const maxItems = numSetting(block, 'maxItems', 6);
      return wrapBand(
        <PublicEventsSection
          locale={lang}
          heading={heading || (lang === 'fa' ? 'رویدادها' : 'Events')}
          events={classSessions.slice(0, maxItems).map((cs) => ({
            id: String(cs.id),
            title: String(lang === 'fa' ? cs.title_fa : cs.title_en || cs.title_fa),
            when: cs.starts_at ? String(cs.starts_at).slice(0, 16).replace('T', ' ') : undefined,
            actionLabel: lang === 'fa' ? 'رزرو' : 'Book',
            onAction: enabledModules.includes('service') ? () => navigate('/book') : undefined,
          }))}
        />,
      );
    }

    if (id === 'reviews' && reviews.length > 0) {
      const maxItems = numSetting(block, 'maxItems', 6);
      return wrapBand(
        <>
          {renderSectionHead(
            heading || (lang === 'fa' ? 'نظرات مشتریان' : 'Guest Reviews'),
            lang === 'fa' ? 'از زبان مهمانان' : 'Word on the street',
            <Star width={18} height={18} aria-hidden="true" />,
          )}
          <div className="sf-review-grid">
            {reviews.slice(0, maxItems).map((rv) => (
              <div key={String(rv.id)} className="sf-review-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong>{rv.customer_name}</strong>
                  <Badge tone="accent">{formatNumber(Number(rv.rating || 5), locale)} ★</Badge>
                </div>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--sf-muted)' }}>{rv.comment}</p>
              </div>
            ))}
          </div>
        </>,
      );
    }

    return null;
  };

  const trackSteps = (() => {
    const st = trackResult?.status || 'open';
    const preparing = st === 'in_progress' || st === 'preparing' || st === 'packing' || st === 'shipped' || st === 'ready' || st === 'fulfilled' || st === 'delivered';
    const ready = st === 'ready' || st === 'shipped' || st === 'fulfilled' || st === 'delivered';
    return [
      { label: lang === 'fa' ? 'ثبت شده' : 'Received', active: true },
      { label: lang === 'fa' ? 'در حال آماده‌سازی' : 'Preparing', active: preparing },
      { label: lang === 'fa' ? 'آماده / ارسال‌شده' : 'Ready / Shipped', active: ready },
    ];
  })();

  let visualBandCounter = 0;

  if (isLoginRoute) {
    const nextPath = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('next') || '/' : '/';
    return (
      <TenantLogin
        businessName={businessName}
        logoUrl={settings?.logo_url || undefined}
        title={lang === 'fa' ? 'ورود به حساب' : 'Sign in'}
        subtitle={lang === 'fa' ? 'سفارش‌ها و حساب شما با CHTH ID همراه می‌ماند.' : 'Your orders and account stay with CHTH ID.'}
        nextPath={nextPath}
      />
    );
  }

  return (
    <StorefrontShell
      businessName={businessName}
      logoUrl={settings?.logo_url}
      nav={navLinks}
      onNavigate={navigate}
      skipLabel={lang === 'fa' ? 'پرش به محتوا' : 'Skip to content'}
      isOpen={isOpenNow}
      openLabel={lang === 'fa' ? 'باز است' : 'Open'}
      closedLabel={lang === 'fa' ? 'بسته است' : 'Closed'}
      cartCount={cartCount}
      cartCountLabel={formatNumber(cartCount, locale)}
      cartLabel={copy.cart}
      onCartClick={() => setCheckoutOpen(true)}
      account={{
        signedIn: Boolean(session?.authenticated),
        loginHref: `/login?next=${encodeURIComponent(pathname || '/')}`,
        loginLabel: copy.signIn,
        logoutLabel: copy.signOut,
        daily: session?.authenticated && session.access?.daily
          ? { href: surfaceUrl('daily'), label: copy.dailyPanel }
          : null,
        admin: session?.authenticated && session.access?.admin
          ? { href: surfaceUrl('admin'), label: copy.adminPanel }
          : null,
        onLogout: () => {
          void apiJson('/api/auth/logout', { method: 'POST' }).finally(() => {
            setSession({ authenticated: false, access: { daily: false, admin: false } });
            if (pathname !== '/') navigate('/');
          });
        },
      }}
      footer={{
        businessName,
        tagline: settings?.tagline || undefined,
        hoursSummary,
        linksLabel: lang === 'fa' ? 'دسترسی سریع' : 'Quick links',
        contactLabel: lang === 'fa' ? 'تماس و نشانی' : 'Contact',
        mapLabel: lang === 'fa' ? 'نقشه' : 'Map',
        links: [
          ...navLinks.map((link) => ({ path: link.path, label: link.label })),
          { path: '/track', label: lang === 'fa' ? 'پیگیری سفارش' : 'Track order' },
        ],
        address: footerAddress || undefined,
        phone: settings?.contact_phone || social.phone || undefined,
        mapHref: mapQuery ? `https://maps.google.com/?q=${mapQuery}` : undefined,
        social: socialLinks,
      }}
    >
      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title={lang === 'fa' ? 'جستجو در منو و فروشگاه' : 'Search menu and store'}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'fa' ? 'نام آیتم را بنویسید…' : 'Type an item name…'}
            autoComplete="off"
          />
          {searchHits.map((item) => (
            <button
              key={item.id}
              type="button"
              className="sf-pill-btn"
              style={{ justifyContent: 'space-between' }}
              onClick={() => {
                setSearchOpen(false);
                if (item.item_type === 'physical') navigate('/store');
                else if (item.item_type === 'service' || item.item_type === 'bookable') navigate('/book');
                else navigate('/menu');
              }}
            >
              <span>{item.name}</span>
              <span className="sf-price">{money(item.base_price)}</span>
            </button>
          ))}
          {searchQuery.trim() && searchHits.length === 0 && (
            <p style={{ margin: 0, color: 'var(--sf-muted)' }}>{lang === 'fa' ? 'چیزی پیدا نشد.' : 'No matches.'}</p>
          )}
        </div>
      </Dialog>

      {draftPreview && (
        <Notice tone="warning">
          {lang === 'fa'
            ? 'در حال پیش‌نمایش پیش‌نویس منتشرنشده هستید. بازدیدکنندگان هنوز نسخه منتشرشده را می‌بینند.'
            : 'Previewing unpublished draft layout. Visitors still see the published version.'}
        </Notice>
      )}
      {orderDone && <Notice tone="success">{orderDone}</Notice>}

      {isJournalRoute ? (
        <div style={{ display: 'grid', gap: 20 }}>
          <StorefrontHero
            businessName={lang === 'fa' ? 'مجله' : 'Journal'}
            eyebrow={businessName}
            locationLabel={settings?.city || undefined}
            tagline={lang === 'fa' ? 'خبرها، پیشنهادها و تازه‌های این کسب‌وکار.' : 'News, offers, and updates from this business.'}
          />
          {settings?.shout_out && <Notice tone="accent">{settings.shout_out}</Notice>}
          {promotions.length > 0 && (
            <PromotionsStrip
              promos={promotions.slice(0, 8).map((p) => ({
                id: String(p.id),
                title: String(p.name),
                badge: p.kind === 'fixed' ? money(Number(p.value || 0)) : `${formatNumber(Number(p.value || 0), locale)}%`,
              }))}
            />
          )}
          {reviews.length > 0 && (
            <section className="sf-section">
              <h2>{lang === 'fa' ? 'از مهمان‌ها' : 'From guests'}</h2>
              <div className="sf-review-grid">
                {reviews.slice(0, 6).map((rv, idx) => (
                  <div key={String(rv.id || idx)} className="sf-review-card">
                    <strong>{rv.customer_name}</strong>
                    <p style={{ margin: '6px 0 0' }}>{rv.comment || rv.body || ''}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          {!settings?.shout_out && promotions.length === 0 && reviews.length === 0 && (
            <Notice>
              {lang === 'fa'
                ? 'هنوز مطلبی در مجله نیست. به‌زودی خبرها و پیشنهادهای تازه اینجا می‌آید.'
                : 'The journal is quiet for now. Fresh notes and offers will land here soon.'}
            </Notice>
          )}
        </div>
      ) : brandingPage ? (
        <div className="sf-section" style={{ display: 'grid', gap: 20 }}>
          <PublicBrandingPages page={brandingPage} settings={settings} onNavigate={navigate} />
          {brandingPage === 'about' && (
            <PublicBrandingPages page="contact" settings={settings} onNavigate={navigate} />
          )}
        </div>
      ) : isTrackRoute ? (
        <div style={{ display: 'grid', gap: 20 }}>
          <StorefrontHero
            businessName={lang === 'fa' ? 'پیگیری سفارش' : 'Track your order'}
            eyebrow={businessName}
            locationLabel={settings?.city || undefined}
            tagline={lang === 'fa' ? 'کد پیگیری کافه یا فروشگاه را وارد کنید تا وضعیت لحظه‌ای سفارش را ببینید.' : 'Enter your cafe or store tracking code to check live order progress.'}
            logoUrl={settings?.logo_url || undefined}
            actions={
              <button type="button" className="sf-pill-btn" onClick={() => navigate('/')}>
                {lang === 'fa' ? 'بازگشت به صفحه اصلی' : 'Back home'}
              </button>
            }
          />
          <section className="sf-section">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runUnifiedTrack(trackCodeInput);
              }}
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}
            >
              <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                <Field label={lang === 'fa' ? 'کد پیگیری سفارش' : 'Order tracking code'}>
                  {(id) => (
                    <Input
                      id={id}
                      dir="ltr"
                      spellCheck={false}
                      autoComplete="off"
                      value={trackCodeInput}
                      onChange={(e) => setTrackCodeInput(e.target.value)}
                      placeholder={lang === 'fa' ? 'مثلاً CF-123ABC یا TRK-…' : 'e.g. CF-123ABC or TRK-…'}
                    />
                  )}
                </Field>
              </div>
              <Button variant="primary" type="submit" loading={trackLoading} icon={<Search width={15} height={15} aria-hidden="true" />}>
                {lang === 'fa' ? 'بررسی وضعیت' : 'Track'}
              </Button>
            </form>
            {trackError && <Notice tone="danger">{trackError}</Notice>}
          </section>

          {trackResult && (
            <OrderTrackingView
              title={lang === 'fa' ? 'وضعیت سفارش شما' : 'Your order status'}
              code={trackResult.code}
              steps={trackSteps}
              items={trackResult.items.map((it) => ({
                key: it.key,
                name: it.name,
                qtyLabel: formatNumber(it.qty, locale),
                totalLabel: money(it.total),
              }))}
              totalLabel={`${lang === 'fa' ? 'جمع کل:' : 'Total:'} ${money(trackResult.totalAmount)}`}
            />
          )}
        </div>
      ) : bookingOnlyRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری…' : 'Loading booking…'}</Notice>}>
          <ServicePublicPanel
            items={bookableItems}
            currency={currency}
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            manageToken={manageToken}
            sections={layout.verticals.service}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isStoreRoute && (enabledModules.includes('store') || storeTrackCode) ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری فروشگاه…' : 'Loading storefront…'}</Notice>}>
          <StorePublicPanel
            currency={currency}
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            trackCodeParam={storeTrackCode}
            sections={layout.verticals.store}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isStoreRoute && enabledModules.includes('cafe') ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری منو…' : 'Loading menu…'}</Notice>}>
          <CafePublicPanel
            sections={layout.verticals.cafe}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isStoreRoute && enabledModules.includes('service') ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری…' : 'Loading booking…'}</Notice>}>
          <ServicePublicPanel
            items={bookableItems}
            currency={currency}
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            sections={layout.verticals.service}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isStoreRoute && enabledModules.includes('gym') ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری باشگاه…' : 'Loading gym…'}</Notice>}>
          <GymPublicPanel
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            sections={layout.verticals.gym}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isStoreRoute ? (
        <Notice>{lang === 'fa' ? 'هنوز کالایی در فروشگاه نیست.' : 'The shop is empty for now.'}</Notice>
      ) : isGymRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری باشگاه…' : 'Loading gym…'}</Notice>}>
          <GymPublicPanel
            businessName={businessName}
            tagline={settings?.tagline || undefined}
            logoUrl={settings?.logo_url || undefined}
            sharedToken={gymSharedToken}
            sections={layout.verticals.gym}
            onNavigate={navigate}
          />
        </Suspense>
      ) : isMenuRoute ? (
        <Suspense fallback={<Notice>{lang === 'fa' ? 'در حال بارگذاری منو…' : 'Loading menu…'}</Notice>}>
          <CafePublicPanel
            trackCodeParam={menuTrackCode}
            tableIdParam={tableParam || undefined}
            sections={layout.verticals.cafe}
            onNavigate={navigate}
          />
        </Suspense>
      ) : (
        <>
          {layout.publicBlocks
            .filter((block) => block.enabled)
            .map((block) => {
              const isBand = !['hero', 'announcement', 'promos'].includes(block.id);
              const rendered = renderHomeBlock(block, visualBandCounter);
              if (rendered && isBand) visualBandCounter += 1;
              return rendered;
            })}

          {items.length === 0 && !heroEnabled && (
            <section className="sf-section">
              <h2>{businessName}</h2>
              <p style={{ margin: 0, color: 'var(--sf-muted)' }}>
                {lang === 'fa' ? 'هنوز آیتمی ثبت نشده است. از پنل مدیریت اضافه کنید.' : 'No catalog items yet. Add items from your Admin dashboard.'}
              </p>
            </section>
          )}

          {activeHomeItem && (
            <CatalogItemDrawer
              open={Boolean(activeHomeItem)}
              onClose={() => setActiveHomeItem(null)}
              name={activeHomeItem.name}
              description={activeHomeItem.description || undefined}
              imageUrl={activeHomeItem.image_url || undefined}
              priceLabel={money(activeHomeItem.base_price * homeDetailQty)}
              badge={activeHomeItem.badge || undefined}
              tags={[
                parseItemAttributes(activeHomeItem.attributes_json).dietaryLabels,
                parseItemAttributes(activeHomeItem.attributes_json).allergens,
              ].flatMap((value) => value.split(',').map((part) => part.trim()).filter(Boolean).map((tag) => localizePublicTag(tag, lang)))}
              saved={savedItems.has(activeHomeItem.id)}
              saveLabel={savedItems.has(activeHomeItem.id) ? copy.unsave : copy.save}
              onToggleSaved={() => savedItems.toggle(activeHomeItem.id)}
              forPerson={homeDetailNote}
              forPersonLabel={lang === 'fa' ? 'یادداشت سفارش (اختیاری)' : 'Order note (optional)'}
              onForPersonChange={setHomeDetailNote}
              quantity={homeDetailQty}
              quantityLabel={formatNumber(homeDetailQty, locale)}
              decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
              increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
              onQuantityChange={setHomeDetailQty}
              addLabel={lang === 'fa' ? 'افزودن به سبد' : 'Add to cart'}
              disabled={!activeHomeItem.is_in_stock}
              onAddToCart={() => {
                addToCart(activeHomeItem, homeDetailQty, homeDetailNote.trim());
                setActiveHomeItem(null);
              }}
            />
          )}

        </>
      )}

      {cartCount > 0 && !checkoutOpen && (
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
        footer={
          homeCartCount > 0 ? (
            <div className="sf-checkout-footer-bar">
              <div className="sf-checkout-footer-total">
                <span>{lang === 'fa' ? 'جمع کل' : 'Total'}</span>
                <strong className="tabular">{money(grandTotal)}</strong>
              </div>
              <Button variant="primary" type="submit" form="public-home-checkout-form" disabled={!cart.length}>
                {lang === 'fa' ? 'ثبت سفارش' : 'Place Order'}
              </Button>
            </div>
          ) : undefined
        }
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {cartCount === 0 && (
            <EmptyState
              compact
              title={lang === 'fa' ? 'سبد خرید خالی است' : 'Your cart is empty'}
              description={lang === 'fa' ? 'از منو یا فروشگاه آیتم انتخاب کنید.' : 'Browse the menu or store to add items.'}
              action={
                <Button variant="primary" size="sm" onClick={() => setCheckoutOpen(false)}>
                  {lang === 'fa' ? 'مشاهده محصولات' : 'Browse items'}
                </Button>
              }
            />
          )}
          {storeCart.map((c, idx) => (
            <CartLineItem
              key={`store-${c.product?.id ?? idx}-${c.variant?.id ?? 'base'}`}
              name={c.product?.name ?? (lang === 'fa' ? 'کالا' : 'Item')}
              subtitle={c.variant ? String(lang === 'fa' ? c.variant.title_fa : c.variant.title_en || c.variant.title_fa) : undefined}
              quantity={Number(c.quantity || 0)}
              quantityLabel={formatNumber(Number(c.quantity || 0), locale)}
              lineTotalLabel={money(Number(c.variant?.price ?? c.product?.base_price ?? 0) * Number(c.quantity || 0))}
            />
          ))}
          {cafeCart.map((c, idx) => (
            <CartLineItem
              key={`cafe-${c.key ?? idx}`}
              name={c.item?.name ?? (lang === 'fa' ? 'آیتم منو' : 'Menu item')}
              subtitle={Array.isArray(c.variantLabels) && c.variantLabels.length > 0 ? c.variantLabels.join(' · ') : undefined}
              quantity={Number(c.quantity || 0)}
              quantityLabel={formatNumber(Number(c.quantity || 0), locale)}
              lineTotalLabel={money(Number(c.unitPrice || 0) * Number(c.quantity || 0))}
            />
          ))}
          {storeCartCount > 0 && (
            <Button variant="outline" type="button" onClick={() => { setCheckoutOpen(false); navigate('/store'); }}>
              {lang === 'fa' ? 'تسویه فروشگاه' : 'Store checkout'}
            </Button>
          )}
          {cafeCartCount > 0 && (
            <Button variant="outline" type="button" onClick={() => { setCheckoutOpen(false); navigate('/menu'); }}>
              {lang === 'fa' ? 'تسویه منو' : 'Menu checkout'}
            </Button>
          )}
          {homeCartCount > 0 && (
            <form id="public-home-checkout-form" onSubmit={(e) => void submitOrder(e)} style={{ display: 'grid', gap: 12 }}>
              <div className="sf-cart-list">
                {cart.map((c) => (
                  <CartLineItem
                    key={c.item.id}
                    name={c.item.name}
                    subtitle={c.note || undefined}
                    quantity={c.quantity}
                    quantityLabel={formatNumber(c.quantity, locale)}
                    lineTotalLabel={money(c.item.base_price * c.quantity)}
                    decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
                    increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
                    removeLabel={lang === 'fa' ? `حذف ${c.item.name}` : `Remove ${c.item.name}`}
                    onDecrement={() => setCartQty(c.item, c.quantity - 1)}
                    onIncrement={() => setCartQty(c.item, c.quantity + 1)}
                    onRemove={() => setCartQty(c.item, 0)}
                  />
                ))}
              </div>
              <Field label={lang === 'fa' ? 'نام شما' : 'Your Name'}>
                {(id) => (
                  <Input
                    id={id}
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                )}
              </Field>
              <Field label={lang === 'fa' ? 'یادداشت یا نشانی' : 'Notes / Address'}>
                {(id) => (
                  <Input
                    id={id}
                    autoComplete="street-address"
                    value={guestNote}
                    onChange={(e) => setGuestNote(e.target.value)}
                  />
                )}
              </Field>
              {cart.some((c) => c.item.item_type === 'menu_item') && !tableParam && (
                <PickupTimeSelector
                  locale={lang}
                  slots={pickupSlots}
                  value={pickupSlot}
                  onChange={setPickupSlot}
                  formatSlot={(slot) => formatDigits(slot, lang)}
                />
              )}
              {needsShipping && shippingZones.length > 0 && (
                <Field label={lang === 'fa' ? 'محدوده ارسال' : 'Shipping Zone'}>
                  {(id) => (
                    <ChthSelect
                      id={id}
                      value={selectedZoneId}
                      onChange={setSelectedZoneId}
                      options={shippingZones.map((z) => ({ value: z.id, label: `${z.name} (${money(Number(z.flat_rate || 0))})` }))}
                    />
                  )}
                </Field>
              )}
              {needsShipping && (
                <Field label={lang === 'fa' ? 'درگاه پرداخت' : 'Payment Gateway'}>
                  {(id) => (
                    <ChthSelect
                      id={id}
                      value={paymentProvider}
                      onChange={(v) => setPaymentProvider(v as PaymentProviderId)}
                      options={[
                        { value: 'zarinpal', label: 'Zarinpal' },
                        { value: 'stripe', label: 'Stripe' },
                      ]}
                    />
                  )}
                </Field>
              )}
              <CartSummary
                totalLabel={lang === 'fa' ? 'جمع کل' : 'Total'}
                totalValue={money(grandTotal)}
              />
            </form>
          )}
        </div>
      </CheckoutSheet>
    </StorefrontShell>
  );
}
