import React, { useEffect, useState } from 'react';
import {
  Button,
  Card,
  CatalogItemCard,
  CatalogItemDrawer,
  CheckoutSheet,
  EmptyState,
  Input,
  Notice,
  StickyCartBar,
  StorefrontHero,
  formatMoney,
  useLocale,
  notifyPublicCart,
} from '@chth/ui';
import {
  StoreCheckoutForm,
  StoreFilterBar,
  StoreOrderTrackingTimeline,
  deriveStockBadge,
  type StoreProductItem,
} from '@chth/ui/store';
import { PublicFilterChips, publicCopyFor, useSavedItems, type PublicMenuFilters } from '@chth/ui';
import { MessageCircle, Search } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { calculateStoreCheckout } from '../src/checkout.ts';
import { formatDigits } from '../src/persian.ts';
import { storeRepo } from './repo.ts';

interface CartEntry {
  product: Record<string, any>;
  variant?: Record<string, any> | null;
  quantity: number;
}

const CART_STORAGE_KEY = 'chth_store_cart_v1';

export default function StorePublicPanel({
  currency = 'IRT',
  businessName,
  tagline,
  logoUrl,
  whatsappNumber = '',
  telegramUsername = '',
  trackCodeParam,
  sections,
  onNavigate,
}: {
  currency?: string;
  businessName?: string;
  tagline?: string;
  logoUrl?: string;
  whatsappNumber?: string;
  telegramUsername?: string;
  trackCodeParam?: string;
  sections?: { id: string; enabled: boolean }[];
  onNavigate?: (path: string) => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const safeCurrency = currency || 'IRT';

  const [products, setProducts] = useState<Record<string, any>[]>([]);
  const [categories, setCategories] = useState<Record<string, any>[]>([]);
  const [zones, setZones] = useState<Record<string, any>[]>([]);
  const [settings, setSettings] = useState<Record<string, any> | null>(null);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const savedItems = useSavedItems();
  const [menuFilters, setMenuFilters] = useState<PublicMenuFilters>({});
  const copy = publicCopyFor(lang);
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<Record<string, string>>({});
  const [detailProduct, setDetailProduct] = useState<Record<string, any> | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [cart, setCart] = useState<CartEntry[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [quote, setQuote] = useState<Record<string, any> | null>(null);
  const [zoneId, setZoneId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'card_to_card' | 'zarinpal'>('cod');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [city, setCity] = useState('');
  const [street, setStreet] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');

  const [orderPlaced, setOrderPlaced] = useState<{ id: string; order_number: string; tracking_code: string } | null>(null);
  const [rfqItem, setRfqItem] = useState<Record<string, any> | null>(null);
  const [rfqMsg, setRfqMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [trackLookup, setTrackLookup] = useState(trackCodeParam || '');
  const [tracked, setTracked] = useState<{ order: Record<string, any>; items: Record<string, any>[] } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch { /* ignore */ }
    notifyPublicCart();
  }, [cart]);

  useEffect(() => {
    void storeRepo.listCategories().then((r) => setCategories(r.categories ?? [])).catch(() => {});
    void storeRepo
      .listZones()
      .then((r) => {
        const z = r.data ?? [];
        setZones(z);
        if (z[0]?.id) setZoneId(z[0].id);
      })
      .catch(() => {});
    void storeRepo.getSettings().then((r) => setSettings(r.data ?? null)).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void storeRepo
        .listProducts({ q: search || undefined, categoryId: catFilter || undefined, inStock: inStockOnly })
        .then((r) => setProducts(r.data ?? []))
        .catch(() => {});
    }, 120);
    return () => clearTimeout(timer);
  }, [search, catFilter, inStockOnly]);

  useEffect(() => {
    if (trackCodeParam) {
      setTrackLookup(trackCodeParam);
      void storeRepo.trackOrder(trackCodeParam).then((r) => setTracked(r)).catch(() => {});
    }
  }, [trackCodeParam]);

  useEffect(() => {
    if (cart.length === 0) {
      setQuote(null);
      return;
    }
    void storeRepo
      .quoteCart({
        items: cart.map((c) => ({ catalog_item_id: c.product.id, variant_id: c.variant?.id ?? null, quantity: c.quantity })),
        coupon_code: appliedCoupon || undefined,
        zone_id: zoneId || null,
      })
      .then((r) => setQuote(r.data))
      .catch(() => {});
  }, [cart, appliedCoupon, zoneId]);

  const activeZone = zones.find((z) => z.id === zoneId) ?? null;
  const fallbackTotals = calculateStoreCheckout({
    lines: cart.map((c) => ({
      catalog_item_id: c.product.id,
      name: c.product.name,
      unit_price: Number(c.variant?.price ?? c.product.base_price ?? 0),
      quantity: c.quantity,
    })),
    shippingZone: activeZone
      ? { id: activeZone.id, name: activeZone.name, flat_rate: Number(activeZone.flat_rate || 0), free_over_subtotal: activeZone.free_over_subtotal }
      : null,
  });
  const totals = quote ?? fallbackTotals;
  const visibleProducts = products.filter((prod) => {
    if (menuFilters.onlySaved && !savedItems.has(String(prod.id))) return false;
    if ((menuFilters.onlyInStock || inStockOnly) && (prod.sold_out || prod.is_in_stock === 0)) return false;
    return true;
  });

  const addToCart = (product: Record<string, any>, quantity = 1) => {
    const vars = Array.isArray(product.variants) ? product.variants : [];
    const chosenVarId = selectedVariantByItem[product.id] || vars[0]?.id;
    const variant = vars.find((v: Record<string, any>) => v.id === chosenVarId) ?? null;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id && (c.variant?.id ?? null) === (variant?.id ?? null));
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + quantity } : c));
      }
      return [...prev, { product, variant, quantity }];
    });
  };

  const mapProduct = (prod: Record<string, any>): StoreProductItem => ({
    id: String(prod.id),
    name: String(prod.name),
    description: prod.description || undefined,
    imageUrl: prod.image_url || undefined,
    basePrice: Number(prod.base_price || 0),
    compareAtPrice: prod.compare_at_price !== undefined && prod.compare_at_price !== null ? Number(prod.compare_at_price) : null,
    effectiveStock: prod.effective_stock !== undefined && prod.effective_stock !== null ? Number(prod.effective_stock) : null,
    soldOut: Boolean(prod.sold_out),
    allowBackorder: Boolean(prod.allow_backorder),
    priceOnRequest: Boolean(prod.price_on_request),
    attributes: prod.attributes ?? {},
    variants: Array.isArray(prod.variants)
      ? prod.variants.map((v: Record<string, any>) => ({
          id: String(v.id),
          titleFa: String(v.title_fa || ''),
          titleEn: v.title_en ? String(v.title_en) : undefined,
          price: Number(v.price || 0),
          compareAtPrice: v.compare_at_price !== undefined && v.compare_at_price !== null ? Number(v.compare_at_price) : null,
          stockQty: Number(v.stock_qty ?? 0),
        }))
      : [],
  });

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;
    setErr(null);
    setSubmitting(true);
    try {
      const res = await storeRepo.checkout({
        idempotency_key: `chk_${crypto.randomUUID()}`,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        address: { city: city.trim(), street: street.trim(), postal_code: postalCode.trim() },
        zone_id: zoneId || null,
        coupon_code: appliedCoupon || undefined,
        payment_method: paymentMethod,
        receipt_url: receiptUrl.trim() || undefined,
        items: cart.map((c) => ({
          catalog_item_id: c.product.id,
          variant_id: c.variant?.id ?? null,
          quantity: c.quantity,
        })),
      });
      setOrderPlaced({ id: res.id, order_number: res.order_number, tracking_code: res.tracking_code });
      setCart([]);
      setAppliedCoupon('');
      setCheckoutOpen(false);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (trackCodeParam && tracked?.order) {
    return (
      <div style={{ display: 'grid', gap: 18 }}>
        {businessName && (
          <StorefrontHero
            businessName={businessName}
            eyebrow={t['store.track_order']}
            tagline={tagline}
            logoUrl={logoUrl}
          />
        )}
        <StoreOrderTrackingTimeline
          trackingCode={String(tracked.order.tracking_code || trackCodeParam)}
          orderNumber={String(tracked.order.order_number || '')}
          customerName={String(tracked.order.customer_name || '')}
          createdAt={String(tracked.order.created_at || '')}
          status={String(tracked.order.fulfillment_status || tracked.order.status || 'open')}
          carrier={tracked.order.carrier ? String(tracked.order.carrier) : undefined}
          trackingNumber={tracked.order.tracking_number ? String(tracked.order.tracking_number) : undefined}
          items={(tracked.items ?? []).map((it) => ({
            key: String(it.id),
            name: String(it.item_name || ''),
            quantity: Number(it.quantity || 1),
            itemTotal: Number(it.item_total || 0),
          }))}
          totalAmount={Number(tracked.order.total_amount || 0)}
          currency={tracked.order.currency || safeCurrency}
          locale={lang}
          onBack={() => onNavigate?.('/store')}
        />
      </div>
    );
  }

  const waNum = (settings?.whatsapp_number || whatsappNumber || '').replace(/[^\d]/g, '');
  const tgUser = (settings?.telegram_username || telegramUsername || '').replace(/^@/, '');
  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);

  const orderedSections = sections && sections.length > 0
    ? sections
    : [
        { id: 'hero', enabled: true },
        { id: 'catalog', enabled: true },
        { id: 'tracking', enabled: true },
      ];

  const sectionMap: Record<string, React.ReactNode> = {
    hero: businessName ? (
      <StorefrontHero
        key="hero"
        businessName={businessName}
        eyebrow={t.title}
        tagline={tagline || (lang === 'fa' ? 'محصولات منتخب، ارسال سریع و پیگیری آنلاین' : 'Curated products, fast shipping, and live tracking')}
        logoUrl={logoUrl}
      />
    ) : null,
    catalog: (
      <section key="catalog" className="sf-band">
        <StoreFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={t['store.search_placeholder']}
          categories={categories.map((c) => ({ id: String(c.id), name: String(c.name) }))}
          selectedCategoryId={catFilter}
          allLabel={t['store.all_categories']}
          onSelectCategory={setCatFilter}
          inStockOnly={inStockOnly}
          onToggleInStock={setInStockOnly}
          inStockLabel={t['store.in_stock_only']}
          locale={lang}
        />
        <PublicFilterChips
          locale={lang}
          filters={{ ...menuFilters, onlyInStock: menuFilters.onlyInStock || inStockOnly }}
          onChange={(next) => {
            setMenuFilters(next);
            setInStockOnly(Boolean(next.onlyInStock));
          }}
        />

        {visibleProducts.length === 0 ? (
          <section className="sf-section">
            <EmptyState compact title={t.title} description={lang === 'fa' ? 'کالایی یافت نشد.' : 'No matching products found.'} />
          </section>
        ) : (
          <div className="st-product-grid">
            {visibleProducts.map((prod) => {
              const mapped = mapProduct(prod);
              const vars = mapped.variants ?? [];
              const chosenVarId = selectedVariantByItem[prod.id] || vars[0]?.id;
              const activeVar = vars.find((v) => v.id === chosenVarId) ?? vars[0] ?? null;
              const displayPrice = activeVar ? activeVar.price : mapped.basePrice;
              const compareAt = activeVar?.compareAtPrice ?? mapped.compareAtPrice ?? null;
              const stock = deriveStockBadge(
                {
                  stockQty: activeVar ? activeVar.stockQty : mapped.effectiveStock,
                  soldOut: mapped.soldOut,
                  allowBackorder: mapped.allowBackorder,
                },
                lang,
              );
              const soldOut = stock.state === 'sold_out';
              const inCartQty = cart
                .filter((c) => c.product.id === prod.id && (c.variant?.id ?? null) === (activeVar?.id ?? null))
                .reduce((sum, c) => sum + c.quantity, 0);
              return (
                <CatalogItemCard
                  key={prod.id}
                  name={mapped.name}
                  description={mapped.description}
                  imageUrl={mapped.imageUrl}
                  meta={
                    vars.length > 0
                      ? lang === 'fa'
                        ? `${formatDigits(vars.length, 'fa')} تنوع`
                        : `${vars.length} variants`
                      : undefined
                  }
                  priceLabel={formatMoney(displayPrice, { currency: safeCurrency, locale })}
                  compareAtLabel={compareAt && compareAt > displayPrice ? formatMoney(compareAt, { currency: safeCurrency, locale }) : undefined}
                  badge={!soldOut ? stock.label : undefined}
                  badgeTone={stock.tone}
                  fallbackKind="store"
                  soldOut={soldOut}
                  soldOutLabel={lang === 'fa' ? 'ناموجود' : 'Sold out'}
                  priceOnRequest={mapped.priceOnRequest}
                  priceOnRequestLabel={lang === 'fa' ? 'استعلام قیمت' : 'Price on request'}
                  quoteLabel={t['store.request_quote']}
                  addLabel={lang === 'fa' ? 'افزودن' : 'Add'}
                  quantity={vars.length > 0 ? 0 : inCartQty}
                  quantityLabel={formatDigits(inCartQty, lang)}
                  decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
                  increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
                  saved={savedItems.has(String(prod.id))}
                  saveLabel={copy.save}
                  unsaveLabel={copy.unsave}
                  onToggleSaved={() => savedItems.toggle(String(prod.id))}
                  onOpen={() => {
                    setDetailQty(1);
                    setDetailProduct(prod);
                  }}
                  onAdd={() => addToCart(prod, 1)}
                  onQuantityChange={(next) => {
                    const targetVarId = activeVar?.id ?? null;
                    setCart((prev) => {
                      if (next <= 0) {
                        return prev.filter((c) => !(c.product.id === prod.id && (c.variant?.id ?? null) === targetVarId));
                      }
                      const idx = prev.findIndex((c) => c.product.id === prod.id && (c.variant?.id ?? null) === targetVarId);
                      if (idx < 0) return prev;
                      return prev.map((c, i) => (i === idx ? { ...c, quantity: next } : c));
                    });
                  }}
                  onRequestQuote={() => setRfqItem(prod)}
                />
              );
            })}
          </div>
        )}
      </section>
    ),
    tracking: (
      <section key="tracking" className="sf-band sf-band--warm">
        <div className="sf-section-head">
          <div className="sf-section-title-group">
            <span className="sf-section-eyebrow">{lang === 'fa' ? 'ارسال و تحویل' : 'Order lookup'}</span>
            <h2>{t['store.track_order']}</h2>
          </div>
          <Search width={18} height={18} aria-hidden="true" />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Input
            dir="ltr"
            spellCheck={false}
            autoComplete="off"
            aria-label={t['store.track_order']}
            placeholder="TRK-…"
            value={trackLookup}
            onChange={(e) => setTrackLookup(e.target.value)}
            style={{ flex: '1 1 200px' }}
          />
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              if (trackLookup.trim()) onNavigate?.(`/store/track/${trackLookup.trim()}`);
            }}
          >
            {t['store.track_order']}
          </Button>
        </div>
      </section>
    ),
  };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {err && <Notice tone="danger">{err}</Notice>}
      {rfqMsg && <Notice tone="success">{rfqMsg}</Notice>}

      {orderPlaced && (
        <Notice tone="success">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span>
              <strong>{lang === 'fa' ? 'سفارش ثبت شد:' : 'Order placed:'}</strong> {orderPlaced.order_number} ·{' '}
              <code dir="ltr">{orderPlaced.tracking_code}</code>
            </span>
            <Button size="sm" variant="secondary" onClick={() => onNavigate?.(`/store/track/${orderPlaced.tracking_code}`)}>
              {t['store.track_order']}
            </Button>
          </div>
        </Notice>
      )}

      {orderedSections.filter((s) => s.enabled).map((s) => sectionMap[s.id] ?? null)}

      {rfqItem && (
        <Card
          title={`${t['store.request_quote']} · ${rfqItem.name}`}
          action={
            <Button size="sm" variant="ghost" aria-label={lang === 'fa' ? 'بستن' : 'Close'} onClick={() => setRfqItem(null)}>
              ×
            </Button>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void storeRepo
                .submitRfq({ customer_name: customerName, customer_phone: customerPhone, items: [{ catalog_item_id: rfqItem.id, name: rfqItem.name, quantity: 1 }] })
                .then((r) => {
                  setRfqMsg(`${lang === 'fa' ? 'درخواست قیمت ثبت شد:' : 'Quote requested:'} ${r.tracking_code}`);
                  setRfqItem(null);
                });
            }}
            style={{ display: 'grid', gap: 10 }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              <Input aria-label={lang === 'fa' ? 'نام' : 'Name'} autoComplete="name" placeholder={lang === 'fa' ? 'نام' : 'Name'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              <Input aria-label={lang === 'fa' ? 'شماره تماس' : 'Phone'} dir="ltr" type="tel" inputMode="tel" autoComplete="tel" placeholder="0912…" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="primary" type="submit" size="sm">{t['store.request_quote']}</Button>
              {waNum && (
                <Button
                  href={`https://wa.me/${waNum}?text=${encodeURIComponent(`سلام، استعلام قیمت ${rfqItem.name}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="outline"
                  size="sm"
                  icon={<MessageCircle width={14} height={14} aria-hidden="true" />}
                >
                  WhatsApp
                </Button>
              )}
              {tgUser && (
                <Button
                  href={`https://t.me/${tgUser}?text=${encodeURIComponent(`استعلام قیمت ${rfqItem.name}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="outline"
                  size="sm"
                >
                  Telegram
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}

      {cartCount > 0 && (
        <StickyCartBar
          countLabel={formatDigits(cartCount, lang)}
          label={lang === 'fa' ? 'مشاهده سبد و تسویه حساب' : 'View cart & checkout'}
          totalLabel={formatMoney(Number(totals.totalAmount || 0), { currency: safeCurrency, locale })}
          onClick={() => setCheckoutOpen(true)}
        />
      )}

      <CatalogItemDrawer
        open={Boolean(detailProduct)}
        onClose={() => {
          setDetailProduct(null);
          setDetailQty(1);
        }}
        name={detailProduct ? String(detailProduct.name) : ''}
        description={detailProduct?.description || undefined}
        imageUrl={detailProduct?.image_url || undefined}
        priceLabel={(() => {
          if (!detailProduct) return '';
          const mapped = mapProduct(detailProduct);
          const vars = mapped.variants ?? [];
          const chosenId = selectedVariantByItem[detailProduct.id] || vars[0]?.id;
          const activeVar = vars.find((v) => v.id === chosenId) ?? vars[0] ?? null;
          return formatMoney((activeVar ? activeVar.price : mapped.basePrice) * detailQty, { currency: safeCurrency, locale });
        })()}
        compareAtLabel={(() => {
          if (!detailProduct) return undefined;
          const mapped = mapProduct(detailProduct);
          const vars = mapped.variants ?? [];
          const chosenId = selectedVariantByItem[detailProduct.id] || vars[0]?.id;
          const activeVar = vars.find((v) => v.id === chosenId) ?? vars[0] ?? null;
          const base = activeVar ? activeVar.price : mapped.basePrice;
          const cmp = activeVar?.compareAtPrice ?? mapped.compareAtPrice ?? null;
          return cmp && cmp > base ? formatMoney(cmp * detailQty, { currency: safeCurrency, locale }) : undefined;
        })()}
        badge={(() => {
          if (!detailProduct) return undefined;
          const mapped = mapProduct(detailProduct);
          const vars = mapped.variants ?? [];
          const chosenId = selectedVariantByItem[detailProduct.id] || vars[0]?.id;
          const activeVar = vars.find((v) => v.id === chosenId) ?? vars[0] ?? null;
          const stock = deriveStockBadge(
            {
              stockQty: activeVar ? activeVar.stockQty : mapped.effectiveStock,
              soldOut: mapped.soldOut,
              allowBackorder: mapped.allowBackorder,
            },
            lang,
          );
          return stock.label;
        })()}
        badgeTone={(() => {
          if (!detailProduct) return 'accent' as const;
          const mapped = mapProduct(detailProduct);
          const vars = mapped.variants ?? [];
          const chosenId = selectedVariantByItem[detailProduct.id] || vars[0]?.id;
          const activeVar = vars.find((v) => v.id === chosenId) ?? vars[0] ?? null;
          return deriveStockBadge(
            {
              stockQty: activeVar ? activeVar.stockQty : mapped.effectiveStock,
              soldOut: mapped.soldOut,
              allowBackorder: mapped.allowBackorder,
            },
            lang,
          ).tone;
        })()}
        attributes={detailProduct ? mapProduct(detailProduct).attributes : undefined}
        saved={detailProduct ? savedItems.has(String(detailProduct.id)) : false}
        saveLabel={detailProduct && savedItems.has(String(detailProduct.id)) ? copy.unsave : copy.save}
        onToggleSaved={detailProduct ? () => savedItems.toggle(String(detailProduct.id)) : undefined}
        skuVariantHeading={lang === 'fa' ? 'انتخاب تنوع' : 'Choose variant'}
        skuVariants={(() => {
          if (!detailProduct) return [];
          const mapped = mapProduct(detailProduct);
          return (mapped.variants ?? []).map((v) => ({
            id: v.id,
            label: lang === 'fa' ? v.titleFa : v.titleEn || v.titleFa,
            priceLabel: formatMoney(v.price, { currency: safeCurrency, locale }),
            disabled: v.stockQty <= 0 && !mapped.allowBackorder,
          }));
        })()}
        selectedSkuVariantId={(() => {
          if (!detailProduct) return undefined;
          const mapped = mapProduct(detailProduct);
          const vars = mapped.variants ?? [];
          return selectedVariantByItem[detailProduct.id] || vars[0]?.id;
        })()}
        onSelectSkuVariant={(vid) => {
          if (detailProduct) setSelectedVariantByItem((p) => ({ ...p, [detailProduct.id]: vid }));
        }}
        quantity={detailQty}
        quantityLabel={formatDigits(detailQty, lang)}
        decreaseLabel={lang === 'fa' ? 'کم کردن' : 'Decrease quantity'}
        increaseLabel={lang === 'fa' ? 'زیاد کردن' : 'Increase quantity'}
        onQuantityChange={setDetailQty}
        addLabel={lang === 'fa' ? 'افزودن به سبد' : 'Add to cart'}
        priceOnRequest={Boolean(detailProduct?.price_on_request)}
        quoteLabel={t['store.request_quote']}
        disabled={(() => {
          if (!detailProduct) return true;
          const mapped = mapProduct(detailProduct);
          const vars = mapped.variants ?? [];
          const chosenId = selectedVariantByItem[detailProduct.id] || vars[0]?.id;
          const activeVar = vars.find((v) => v.id === chosenId) ?? vars[0] ?? null;
          const stock = deriveStockBadge(
            {
              stockQty: activeVar ? activeVar.stockQty : mapped.effectiveStock,
              soldOut: mapped.soldOut,
              allowBackorder: mapped.allowBackorder,
            },
            lang,
          );
          return stock.state === 'sold_out';
        })()}
        onAddToCart={() => {
          if (detailProduct) addToCart(detailProduct, detailQty);
          setDetailProduct(null);
          setDetailQty(1);
        }}
        onRequestQuote={() => {
          if (detailProduct) setRfqItem(detailProduct);
          setDetailProduct(null);
          setDetailQty(1);
        }}
      />

      <CheckoutSheet
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title={t['store.cart_title']}
        footer={
          cart.length > 0 ? (
            <div className="sf-checkout-footer-bar">
              <div className="sf-checkout-footer-total">
                <span>{lang === 'fa' ? 'مبلغ قابل پرداخت' : 'Total'}</span>
                <strong className="tabular">{formatMoney(Number(totals.totalAmount || 0), { currency: safeCurrency, locale })}</strong>
              </div>
              <Button variant="primary" type="submit" form="store-checkout-form" disabled={cart.length === 0} loading={submitting}>
                {lang === 'fa' ? 'ثبت نهایی سفارش' : 'Place order'}
              </Button>
            </div>
          ) : undefined
        }
      >
        <StoreCheckoutForm
          formId="store-checkout-form"
          hideSubmit
          onBrowse={() => setCheckoutOpen(false)}
          lines={cart.map((c) => ({
            key: `${c.product.id}-${c.variant?.id ?? 'base'}`,
            name: String(c.product.name),
            variantLabel: c.variant ? String(lang === 'fa' ? c.variant.title_fa : c.variant.title_en || c.variant.title_fa) : undefined,
            unitPrice: Number(c.variant?.price ?? c.product.base_price ?? 0),
            quantity: c.quantity,
          }))}
          onRemoveLine={(key) => setCart((p) => p.filter((c) => `${c.product.id}-${c.variant?.id ?? 'base'}` !== key))}
          onUpdateQty={(key, nextQty) =>
            setCart((p) =>
              p.map((c) => (`${c.product.id}-${c.variant?.id ?? 'base'}` === key ? { ...c, quantity: nextQty } : c)),
            )
          }
          subtotal={Number(totals.subtotal || 0)}
          discountAmount={Number(totals.discountAmount || 0)}
          shippingFee={Number(totals.shippingFee || 0)}
          totalAmount={Number(totals.totalAmount || 0)}
          freeOverSubtotal={totals.freeOverSubtotal ?? null}
          freeShippingRemaining={totals.freeShippingRemaining ?? null}
          freeShippingProgressPct={Number(totals.freeShippingProgressPct || 0)}
          couponInput={couponInput}
          onCouponInputChange={setCouponInput}
          onApplyCoupon={() => setAppliedCoupon(couponInput.trim())}
          customerName={customerName}
          onCustomerNameChange={setCustomerName}
          customerPhone={customerPhone}
          onCustomerPhoneChange={setCustomerPhone}
          city={city}
          onCityChange={setCity}
          street={street}
          onStreetChange={setStreet}
          postalCode={postalCode}
          onPostalCodeChange={setPostalCode}
          zones={zones.map((z) => ({
            id: String(z.id),
            name: String(z.name),
            flatRate: Number(z.flat_rate || 0),
            freeOverSubtotal: z.free_over_subtotal ?? null,
          }))}
          zoneId={zoneId}
          onZoneChange={setZoneId}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={setPaymentMethod}
          cardInfo={settings?.card_to_card_number ? { number: settings.card_to_card_number, holder: settings.card_to_card_holder } : null}
          receiptUrl={receiptUrl}
          onReceiptUrlChange={setReceiptUrl}
          currency={safeCurrency}
          locale={lang}
          submitting={submitting}
          onSubmit={(e) => void handleCheckout(e)}
        />
      </CheckoutSheet>
    </div>
  );
}
