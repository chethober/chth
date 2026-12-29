import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  CartLineItem,
  CartSummary,
  CatalogItemCard,
  CatalogItemDrawer,
  CategoryRail,
  CheckoutSheet,
  EmptyState,
  Field,
  Input,
  Notice,
  OrderTrackingView,
  PromotionsStrip,
  ChthCodeInput,
  ChthSelect,
  StorefrontHero,
  StickyCartBar,
  useLocale,
  CAFE_CART_KEY,
  notifyPublicCart,
  readStoredJson,
  PickupTimeSelector,
  PublicFilterChips,
  SpinReelCard,
  matchesPublicMenuFilters,
  parseItemAttributes,
  publicCopyFor,
  localizePublicTag,
  useSavedItems,
  type PublicMenuFilters,
} from '@chth/ui';
import { Bell, Search, Star } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import {
  formatJalaliDate,
  formatToman,
  isCafeOpenNow,
  toPersianDigits,
} from '../src/logic.ts';
import { cafeRepo } from './repo.ts';

interface CartLine {
  key: string;
  item: Record<string, any>;
  quantity: number;
  variantIds: string[];
  variantLabels: string[];
  unitPrice: number;
  forPerson: string;
}

export default function CafePublicPanel({
  trackCodeParam,
  tableIdParam,
  sections,
  onNavigate,
}: {
  trackCodeParam?: string;
  tableIdParam?: string;
  sections?: { id: string; enabled: boolean }[];
  onNavigate?: (path: string) => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const digits = (v: string | number) => (lang === 'fa' ? toPersianDigits(v) : String(v));

  const [branches, setBranches] = useState<Record<string, any>[]>([]);
  const [branchId, setBranchId] = useState('main');
  const [categories, setCategories] = useState<Record<string, any>[]>([]);
  const [items, setItems] = useState<Record<string, any>[]>([]);
  const [promotions, setPromotions] = useState<Record<string, any>[]>([]);
  const [hours, setHours] = useState<Record<string, any>[]>([]);
  const [siteSettings, setSiteSettings] = useState<Record<string, any> | null>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const savedItems = useSavedItems();
  const [menuFilters, setMenuFilters] = useState<PublicMenuFilters>({});
  const copy = publicCopyFor(lang);

  // Item detail sheet state
  const [activeItem, setActiveItem] = useState<Record<string, any> | null>(null);
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const [detailQty, setDetailQty] = useState(1);
  const [detailForPerson, setDetailForPerson] = useState('');

  // Cart & checkout sheet state
  const [cart, setCart] = useState<CartLine[]>(() => readStoredJson(CAFE_CART_KEY, []));
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [fulfillment, setFulfillment] = useState<'dine_in' | 'pickup' | 'delivery'>(tableIdParam ? 'dine_in' : 'pickup');
  const [tableId, setTableId] = useState(tableIdParam || '');
  const [deliveryZone, setDeliveryZone] = useState('Central');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'branch' | 'cod' | 'card_to_card'>('branch');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpDevHint, setOtpDevHint] = useState<string | null>(null);
  const [memberInfo, setMemberInfo] = useState<Record<string, any> | null>(null);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Tracking & review state
  const [trackInput, setTrackInput] = useState(trackCodeParam || '');
  const [tracked, setTracked] = useState<{ order: Record<string, any>; items: Record<string, any>[]; tickets: Record<string, any>[] } | null>(null);
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  const loadMenu = async (b = branchId, q = query) => {
    const [menuRes, slotsRes] = await Promise.all([
      cafeRepo.getMenu(b, q).catch(() => ({ branches: [], categories: [], items: [], promotions: [], hours: [], settings: null })),
      cafeRepo.getSlots(b).catch(() => ({ slots: [] })),
    ]);
    setBranches(menuRes.branches ?? []);
    setCategories(menuRes.categories ?? []);
    setItems(menuRes.items ?? []);
    setPromotions(menuRes.promotions ?? []);
    setHours(menuRes.hours ?? []);
    setSiteSettings(menuRes.settings ?? null);
    setSlots(slotsRes.slots ?? []);
  };

  useEffect(() => {
    void loadMenu(branchId, query);
  }, [branchId, query]);

  useEffect(() => {
    if (trackCodeParam) {
      setTrackInput(trackCodeParam);
      void cafeRepo.trackOrder(trackCodeParam).then(setTracked).catch(() => {});
    }
  }, [trackCodeParam]);

  const activeBranch = branches.find((b) => b.id === branchId);
  let zones: { name: string; fee: number; minOrder: number; freeOver?: number }[] = [];
  try {
    zones = JSON.parse(activeBranch?.delivery_zones_json || '[]');
  } catch {
    zones = [];
  }

  const openStatus = isCafeOpenNow(hours as any);
  const filteredItems = items.filter((item) => selectedCategory === 'all' || item.category_id === selectedCategory).filter((item) =>
    matchesPublicMenuFilters(
      {
        id: String(item.id),
        name: String(item.name || ''),
        description: String(item.description || ''),
        badge: String(item.badge || ''),
        isInStock: Boolean(item.is_available),
        attributesJson: String(item.attributes_json || ''),
        categoryIcon: categories.find((c) => String(c.id) === String(item.category_id))?.icon,
      },
      { ...menuFilters, savedIds: savedItems.ids, query },
    ),
  );

  const openDetail = (item: Record<string, any>) => {
    setActiveItem(item);
    setSelectedVariantIds([]);
    setDetailQty(1);
    setDetailForPerson('');
  };

  const quickAdd = (item: Record<string, any>) => {
    const vars = Array.isArray(item.variants) ? item.variants : [];
    if (vars.length > 0) {
      openDetail(item);
      return;
    }
    const price = Number(item.effective_price ?? item.base_price ?? 0);
    setCart((prev) => {
      const key = `${item.id}::`;
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { key, item, quantity: 1, variantIds: [], variantLabels: [], unitPrice: price, forPerson: '' }];
    });
  };

  const addFromDetail = () => {
    if (!activeItem) return;
    const vars = (Array.isArray(activeItem.variants) ? activeItem.variants : []) as Record<string, any>[];
    const picked = vars.filter((v) => selectedVariantIds.includes(String(v.id)));
    const delta = picked.reduce((sum, v) => sum + Number(v.price_modifier || 0), 0);
    const unitPrice = Number(activeItem.effective_price ?? activeItem.base_price ?? 0) + delta;
    const variantLabels = picked.map((v) => String(v.name));
    const key = `${activeItem.id}:${[...selectedVariantIds].sort().join(',')}:${detailForPerson.trim()}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + detailQty } : c));
      return [
        ...prev,
        {
          key,
          item: activeItem,
          quantity: detailQty,
          variantIds: [...selectedVariantIds],
          variantLabels,
          unitPrice,
          forPerson: detailForPerson.trim(),
        },
      ];
    });
    setActiveItem(null);
  };

  const activeItemUnitTotal = (() => {
    if (!activeItem) return 0;
    const vars = (Array.isArray(activeItem.variants) ? activeItem.variants : []) as Record<string, any>[];
    const delta = vars
      .filter((v) => selectedVariantIds.includes(String(v.id)))
      .reduce((sum, v) => sum + Number(v.price_modifier || 0), 0);
    return (Number(activeItem.effective_price ?? activeItem.base_price ?? 0) + delta) * detailQty;
  })();

  useEffect(() => {
    try {
      localStorage.setItem(CAFE_CART_KEY, JSON.stringify(cart));
    } catch { /* ignore */ }
    notifyPublicCart();
  }, [cart]);

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const subtotal = cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0);
  const zoneObj = zones.find((z) => z.name === deliveryZone);
  const shippingFee =
    fulfillment === 'delivery' && zoneObj
      ? zoneObj.freeOver && subtotal >= zoneObj.freeOver
        ? 0
        : Number(zoneObj.fee || 0)
      : 0;
  const total = subtotal + shippingFee;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length || submitting) return;
    setOrderError(null);
    setOrderNotice(null);
    setSubmitting(true);
    try {
      const res = await cafeRepo.placeOrder({
        branch_id: branchId,
        fulfillment_type: fulfillment,
        table_id: fulfillment === 'dine_in' ? tableId : '',
        delivery_zone: fulfillment === 'delivery' ? deliveryZone : '',
        delivery_address: fulfillment === 'delivery' ? deliveryAddress : '',
        scheduled_for: scheduledFor,
        payment_method: paymentMethod,
        customer_phone: customerPhone,
        customer_name: customerName || (lang === 'fa' ? 'مهمان' : 'Guest'),
        items: cart.map((c) => ({
          catalog_item_id: c.item.id,
          quantity: c.quantity,
          variant_ids: c.variantIds,
          variants: c.variantLabels,
          for_person: c.forPerson,
        })),
      });
      setCart([]);
      setCheckoutOpen(false);
      setTrackInput(res.tracking_code);
      setOrderNotice(
        lang === 'fa'
          ? `سفارش ${digits(res.order_number)} ثبت شد · کد پیگیری: ${res.tracking_code}`
          : `Order ${res.order_number} placed · Tracking code: ${res.tracking_code}`,
      );
      if (onNavigate) onNavigate(`/menu/track/${encodeURIComponent(res.tracking_code)}`);
      const trRes = await cafeRepo.trackOrder(res.tracking_code).catch(() => null);
      if (trRes) setTracked(trRes);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : (lang === 'fa' ? 'ثبت سفارش ناموفق بود.' : 'Order failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCall = async (callType: 'waiter' | 'bill') => {
    const target = tableId.trim() || 'T1';
    await cafeRepo.callTable(target, callType);
    setCallNotice(
      lang === 'fa'
        ? `درخواست ${callType === 'waiter' ? 'سالن‌دار' : 'صورت‌حساب'} برای میز ${digits(target)} ارسال شد.`
        : `${callType === 'waiter' ? 'Waiter' : 'Bill'} request sent for table ${target}.`,
    );
  };

  const trackSteps = (() => {
    const status = String(tracked?.order?.status || 'open');
    const ticketStatus = String(tracked?.tickets?.[0]?.status || '');
    const preparing = status === 'in_progress' || ticketStatus === 'preparing' || ticketStatus === 'ready' || ticketStatus === 'bumped' || status === 'fulfilled';
    const ready = ticketStatus === 'ready' || ticketStatus === 'bumped' || status === 'fulfilled';
    return [
      { label: lang === 'fa' ? 'ثبت شده' : 'Received', active: true },
      { label: lang === 'fa' ? 'در حال آماده‌سازی' : 'Preparing', active: preparing },
      { label: lang === 'fa' ? 'آماده تحویل' : 'Ready', active: ready },
    ];
  })();

  const promoCards = promotions.map((p) => ({
    id: String(p.id),
    title: String(p.name),
    badge: p.kind === 'fixed' ? formatToman(Number(p.value || 0), lang) : `${digits(p.value)}%`,
  }));

  const businessTitle = String(siteSettings?.business_name || (lang === 'fa' ? 'کافه نمونه' : 'Sample Cafe'));
  const branchLabel = activeBranch
    ? activeBranch.id === 'main' && activeBranch.name === 'Main Branch' && lang === 'fa'
      ? 'شعبه اصلی'
      : String(activeBranch.name)
    : t.public_menu;

  const orderedCafeSections = sections && sections.length > 0
    ? sections
    : [
        { id: 'hero', enabled: true },
        { id: 'promos', enabled: true },
        { id: 'menu', enabled: true },
      ];

  const cafeSectionMap: Record<string, React.ReactNode> = {
    hero: (
      <StorefrontHero
        key="hero"
        businessName={businessTitle}
        eyebrow={branchLabel}
        tagline={siteSettings?.tagline || undefined}
        shoutOut={siteSettings?.shout_out || undefined}
        logoUrl={siteSettings?.logo_url || undefined}
        isOpen={openStatus.open}
        openLabel={lang === 'fa' ? 'همین حالا باز است' : 'Open now'}
        closedLabel={lang === 'fa' ? 'در حال حاضر بسته است' : 'Closed now'}
        extraMeta={tableId ? <Badge tone="positive">{lang === 'fa' ? `میز ${digits(tableId)}` : `Table ${tableId}`}</Badge> : undefined}
        actions={
          <>
            <button type="button" className="sf-pill-btn" onClick={() => void handleCall('waiter')}>
              <Bell width={14} height={14} aria-hidden="true" /> {t.call_waiter}
            </button>
            <button type="button" className="sf-pill-btn" onClick={() => void handleCall('bill')}>
              {t.request_bill}
            </button>
          </>
        }
      />
    ),
    promos: <PromotionsStrip key="promos" promos={promoCards} />,
    menu: (
      <div key="menu" className="sf-band">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {branches.length > 1 && (
            <ChthSelect
              aria-label={t.branch}
              value={branchId}
              onChange={setBranchId}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          )}
          <div style={{ flex: '1 1 240px', minWidth: 0 }}>
            <Input
              type="search"
              aria-label={t.search_menu}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.search_menu}
            />
          </div>
        </div>

        <SpinReelCard
          locale={lang}
          items={filteredItems.map((item) => ({
            id: String(item.id),
            name: String(item.name),
            priceLabel: formatToman(Number(item.effective_price ?? item.base_price ?? 0), lang),
            soldOut: !item.is_available,
            hasOptions: Array.isArray(item.variants) && item.variants.length > 0,
          }))}
          onOpenItem={(id) => {
            const item = items.find((row) => String(row.id) === id);
            if (item) openDetail(item);
          }}
          onAddItem={(id) => {
            const item = items.find((row) => String(row.id) === id);
            if (item) quickAdd(item);
          }}
        />
        <PublicFilterChips locale={lang} filters={menuFilters} onChange={setMenuFilters} />
        <CategoryRail
          categories={categories.map((c) => ({ id: String(c.id), name: String(c.name) }))}
          selectedId={selectedCategory}
          allLabel={lang === 'fa' ? 'همه دسته‌ها' : 'All'}
          onSelect={setSelectedCategory}
        />

        {filteredItems.length === 0 ? (
          <section className="sf-section">
            <EmptyState
              title={lang === 'fa' ? 'آیتمی یافت نشد' : 'No menu items found'}
              description={lang === 'fa' ? 'فیلتر یا عبارت جستجو را تغییر دهید.' : 'Try changing filters or search query.'}
            />
          </section>
        ) : (
          <div className="sf-grid">
            {filteredItems.map((item) => (
              <CatalogItemCard
                key={String(item.id)}
                name={String(item.name)}
                description={item.description || undefined}
                imageUrl={item.image_url || undefined}
                priceLabel={formatToman(Number(item.effective_price ?? item.base_price ?? 0), lang)}
                badge={item.badge || undefined}
                soldOut={!item.is_available}
                soldOutLabel={t.sold_out}
                addLabel={lang === 'fa' ? 'افزودن' : 'Add'}
                quantity={Array.isArray(item.variants) && item.variants.length > 0 ? 0 : cart.filter((c) => String(c.item.id) === String(item.id)).reduce((sum, c) => sum + c.quantity, 0)}
                quantityLabel={digits(cart.filter((c) => String(c.item.id) === String(item.id)).reduce((sum, c) => sum + c.quantity, 0))}
                decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
                increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
                saved={savedItems.has(String(item.id))}
                saveLabel={copy.save}
                unsaveLabel={copy.unsave}
                onToggleSaved={() => savedItems.toggle(String(item.id))}
                onOpen={() => openDetail(item)}
                onAdd={() => quickAdd(item)}
                onQuantityChange={(next) => {
                  const key = `${item.id}::`;
                  setCart((prev) => {
                    if (next <= 0) return prev.filter((c) => c.key !== key);
                    const idx = prev.findIndex((c) => c.key === key);
                    if (idx < 0) return prev;
                    return prev.map((c, i) => (i === idx ? { ...c, quantity: next } : c));
                  });
                }}
              />
            ))}
          </div>
        )}
      </div>
    ),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {!trackCodeParam && (
        <>
          {callNotice && <Notice tone="success">{callNotice}</Notice>}
          {orderNotice && <Notice tone="success">{orderNotice}</Notice>}
          {orderedCafeSections.filter((s) => s.enabled).map((s) => cafeSectionMap[s.id] ?? null)}
        </>
      )}

      {/* Tracking Section */}
      <section className="sf-band sf-band--warm">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Search width={18} height={18} aria-hidden="true" /> {t.track_order}
          </h2>
          {trackCodeParam && onNavigate && (
            <Button size="sm" variant="secondary" onClick={() => onNavigate('/menu')}>
              {lang === 'fa' ? 'بازگشت به منو' : 'Back to Menu'}
            </Button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 200px', minWidth: 0 }}>
            <Input
              dir="ltr"
              spellCheck={false}
              autoComplete="off"
              aria-label={t.track_order}
              value={trackInput}
              onChange={(e) => setTrackInput(e.target.value)}
              placeholder={lang === 'fa' ? 'کد پیگیری مثلاً CF-123ABC' : 'Tracking code e.g. CF-123ABC'}
            />
          </div>
          <Button
            variant="primary"
            onClick={() => {
              if (!trackInput.trim()) return;
              void cafeRepo.trackOrder(trackInput.trim()).then(setTracked).catch(() => setTracked(null));
            }}
          >
            {t.track_order}
          </Button>
        </div>

        {tracked && (
          <OrderTrackingView
            title={lang === 'fa' ? 'وضعیت سفارش شما' : 'Your Order Status'}
            code={String(tracked.order.tracking_code)}
            steps={trackSteps}
            items={tracked.items.map((it) => ({
              key: String(it.id),
              name: String(it.item_name),
              qtyLabel: digits(it.quantity),
              totalLabel: formatToman(Number(it.item_total || 0), lang),
            }))}
          >
            <div style={{ fontSize: 12, opacity: 0.78 }}>
              {formatJalaliDate(tracked.order.created_at, lang)}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void cafeRepo
                  .submitReview({
                    order_id: tracked.order.order_id,
                    tracking_code: tracked.order.tracking_code,
                    customer_name: tracked.order.customer_name,
                    customer_phone: tracked.order.customer_phone,
                    rating,
                    comment: reviewComment,
                  })
                  .then(() => {
                    setReviewComment('');
                    setReviewNotice(lang === 'fa' ? 'نظر شما ثبت شد.' : 'Thank you for your review!');
                  });
              }}
              style={{ display: 'grid', gap: 10, paddingBlockStart: 10, borderBlockStart: '1px dashed var(--sf-ink-border)' }}
            >
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Star width={15} height={15} aria-hidden="true" /> {t.submit_review}
              </strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[1, 2, 3, 4, 5].map((r) => (
                  <Button
                    key={r}
                    type="button"
                    size="sm"
                    variant={rating === r ? 'primary' : 'secondary'}
                    aria-pressed={rating === r}
                    onClick={() => setRating(r)}
                  >
                    {digits(r)}★
                  </Button>
                ))}
              </div>
              <Input
                aria-label={t.submit_review}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={lang === 'fa' ? 'تجربه خود را بنویسید…' : 'Share your experience…'}
              />
              <Button type="submit" variant="primary" size="sm">{t.submit_review}</Button>
              {reviewNotice && <Notice tone="success">{reviewNotice}</Notice>}
            </form>
          </OrderTrackingView>
        )}
      </section>

      {/* Item Detail Sheet */}
      {activeItem && (
        <CatalogItemDrawer
          open={Boolean(activeItem)}
          onClose={() => setActiveItem(null)}
          name={String(activeItem.name)}
          description={activeItem.description || undefined}
          imageUrl={activeItem.image_url || undefined}
          priceLabel={formatToman(activeItemUnitTotal, lang)}
          badge={activeItem.badge || undefined}
          tags={[
            parseItemAttributes(String(activeItem.attributes_json || '')).dietaryLabels,
            parseItemAttributes(String(activeItem.attributes_json || '')).allergens,
          ].flatMap((value) => value.split(',').map((part) => part.trim()).filter(Boolean).map((tag) => localizePublicTag(tag, lang)))}
          saved={savedItems.has(String(activeItem.id))}
          saveLabel={savedItems.has(String(activeItem.id)) ? copy.unsave : copy.save}
          onToggleSaved={() => savedItems.toggle(String(activeItem.id))}
          variants={((activeItem.variants as Record<string, any>[]) ?? []).map((v) => ({
            id: String(v.id),
            group_name: String(v.group_name || (lang === 'fa' ? 'گزینه‌ها' : 'Options')),
            name: String(v.name),
            priceLabel: Number(v.price_modifier) ? `+${formatToman(Number(v.price_modifier), lang)}` : undefined,
          }))}
          selectedVariantIds={selectedVariantIds}
          onToggleVariant={(id) =>
            setSelectedVariantIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
          }
          forPerson={detailForPerson}
          forPersonLabel={lang === 'fa' ? 'نام روی لیوان / یادداشت (اختیاری)' : 'Name on cup / note (optional)'}
          onForPersonChange={setDetailForPerson}
          quantity={detailQty}
          quantityLabel={digits(detailQty)}
          decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
          increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
          onQuantityChange={setDetailQty}
          addLabel={t.add_to_order}
          onAddToCart={addFromDetail}
          disabled={!activeItem.is_available}
        />
      )}

      {/* Sticky Cart Bar */}
      {cartCount > 0 && !checkoutOpen && (
        <StickyCartBar
          countLabel={digits(cartCount)}
          label={t.your_order}
          totalLabel={formatToman(total, lang)}
          onClick={() => setCheckoutOpen(true)}
        />
      )}

      {/* Checkout Sheet */}
      <CheckoutSheet
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title={t.your_order}
        footer={
          cart.length > 0 ? (
            <div className="sf-checkout-footer-bar">
              <div className="sf-checkout-footer-total">
                <span>{lang === 'fa' ? 'جمع کل' : 'Total'}</span>
                <strong className="tabular">{formatToman(total, lang)}</strong>
              </div>
              <Button type="submit" form="cafe-checkout-form" variant="primary" disabled={!cart.length || submitting} loading={submitting}>
                {t.place_order}
              </Button>
            </div>
          ) : undefined
        }
      >
        <form id="cafe-checkout-form" onSubmit={(e) => void handlePlaceOrder(e)} style={{ display: 'grid', gap: 12 }}>
          {orderError && <Notice tone="danger">{orderError}</Notice>}

          {cart.length === 0 ? (
            <EmptyState
              compact
              title={lang === 'fa' ? 'سبد سفارش خالی است' : 'Your order is empty'}
              description={lang === 'fa' ? 'از منو نوشیدنی یا خوراکی انتخاب کنید.' : 'Choose an item from the menu to get started.'}
              action={
                <Button type="button" variant="primary" size="sm" onClick={() => setCheckoutOpen(false)}>
                  {lang === 'fa' ? 'مشاهده منو' : 'Browse menu'}
                </Button>
              }
            />
          ) : (
            <div className="sf-cart-list">
              {cart.map((c) => (
                <CartLineItem
                  key={c.key}
                  name={String(c.item.name)}
                  subtitle={[...c.variantLabels, c.forPerson].filter(Boolean).join(' · ') || undefined}
                  quantity={c.quantity}
                  quantityLabel={digits(c.quantity)}
                  lineTotalLabel={formatToman(c.unitPrice * c.quantity, lang)}
                  decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
                  increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
                  removeLabel={lang === 'fa' ? `حذف ${c.item.name}` : `Remove ${c.item.name}`}
                  onDecrement={() =>
                    setCart((prev) =>
                      c.quantity <= 1
                        ? prev.filter((x) => x.key !== c.key)
                        : prev.map((x) => (x.key === c.key ? { ...x, quantity: x.quantity - 1 } : x)),
                    )
                  }
                  onIncrement={() =>
                    setCart((prev) => prev.map((x) => (x.key === c.key ? { ...x, quantity: x.quantity + 1 } : x)))
                  }
                  onRemove={() => setCart((prev) => prev.filter((x) => x.key !== c.key))}
                />
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            <Field label={lang === 'fa' ? 'نحوه تحویل' : 'Fulfillment'}>
              <ChthSelect
                value={fulfillment}
                onChange={(v) => setFulfillment(v as 'dine_in' | 'pickup' | 'delivery')}
                options={[
                  { value: 'dine_in', label: t.dine_in },
                  { value: 'pickup', label: t.pickup },
                  { value: 'delivery', label: t.delivery },
                ]}
              />
            </Field>
            <Field label={lang === 'fa' ? 'روش پرداخت' : 'Payment'}>
              <ChthSelect
                value={paymentMethod}
                onChange={(v) => setPaymentMethod(v as 'branch' | 'cod' | 'card_to_card')}
                options={[
                  { value: 'branch', label: t.payment_branch },
                  { value: 'cod', label: t.payment_cod },
                  { value: 'card_to_card', label: t.payment_card_to_card },
                ]}
              />
            </Field>
          </div>

          {fulfillment === 'dine_in' && (
            <Field label={lang === 'fa' ? 'شماره میز' : 'Table'}>
              <Input value={tableId} onChange={(e) => setTableId(e.target.value)} placeholder="T1" />
            </Field>
          )}
          {fulfillment === 'delivery' && (
            <>
              <Field label={t.delivery_zone}>
                <ChthSelect
                  value={deliveryZone}
                  onChange={setDeliveryZone}
                  options={zones.map((z) => ({ value: z.name, label: `${z.name} (${formatToman(z.fee, lang)})` }))}
                />
              </Field>
              <Field label={t.delivery_address}>
                <Input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} required />
              </Field>
            </>
          )}
          {(fulfillment === 'pickup' || slots.length > 0) && (
            <PickupTimeSelector
              locale={lang}
              slots={slots.slice(0, 16)}
              value={scheduledFor}
              onChange={setScheduledFor}
              formatSlot={digits}
            />
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            <Field label={lang === 'fa' ? 'نام' : 'Name'}>
              <Input autoComplete="name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </Field>
            <Field label={lang === 'fa' ? 'شماره موبایل (باشگاه مشتریان)' : 'Phone (optional Club OTP)'}>
              <Input dir="ltr" type="tel" inputMode="tel" autoComplete="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="0912…" />
            </Field>
          </div>

          {customerPhone.length >= 10 && !memberInfo && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void cafeRepo.requestOtp(customerPhone).then((r) => setOtpDevHint(r.dev_code || null))}
              >
                {lang === 'fa' ? 'ارسال کد تأیید' : 'Send OTP'}
              </Button>
              {otpDevHint && (
                <>
                  <ChthCodeInput
                    value={otpCode}
                    onChange={setOtpCode}
                    length={4}
                    maxLength={4}
                    autoComplete="one-time-code"
                    placeholder={otpDevHint}
                    aria-label={lang === 'fa' ? 'کد تأیید ۴ رقمی' : '4-digit OTP'}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void cafeRepo.verifyOtp(customerPhone, otpCode, customerName).then((r) => setMemberInfo(r.member))}
                  >
                    {lang === 'fa' ? 'تأیید' : 'Verify'}
                  </Button>
                </>
              )}
            </div>
          )}
          {memberInfo && (
            <Notice tone="success">
              {lang === 'fa' ? `عضو باشگاه مشتریان (${memberInfo.tier})` : `Club member (${memberInfo.tier})`}
            </Notice>
          )}

          <CartSummary
            rows={
              shippingFee > 0
                ? [{ label: lang === 'fa' ? 'هزینه ارسال' : 'Delivery', value: formatToman(shippingFee, lang) }]
                : []
            }
            totalLabel={lang === 'fa' ? 'جمع کل' : 'Total'}
            totalValue={formatToman(total, lang)}
          />
        </form>
      </CheckoutSheet>
    </div>
  );
}
