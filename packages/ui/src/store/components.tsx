import React, { useState } from 'react';
import { CheckCircle2, Minus, Package, Plus, Printer, Search, Sparkles, Truck } from 'lucide-react';
import { formatDigits, formatDisplayDate, formatTime24h } from '../jalali.ts';
import { formatMoney } from '../money.ts';
import { CategoryRail, FavoriteButton, OrderTrackingView } from '../public/index.tsx';
import { Drawer as HeroDrawer } from '@heroui/react';
import { Button, Field, Input, Progress } from '../react/primitives.tsx';
import { ChthSelect } from '../react/hero-forms.tsx';
import {
  deriveStockBadge,
  fulfillmentStatusLabel,
  fulfillmentStatusSteps,
  type StoreCartLine,
  type StoreFulfillmentOrder,
  type StoreLocale,
  type StoreProductItem,
  type StoreShippingZone,
} from './types.ts';

export function StoreFilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  categories,
  selectedCategoryId,
  allLabel,
  onSelectCategory,
  inStockOnly,
  onToggleInStock,
  inStockLabel,
  locale = 'fa',
}: {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  categories: { id: string; name: string }[];
  selectedCategoryId: string;
  allLabel?: string;
  onSelectCategory: (id: string) => void;
  inStockOnly: boolean;
  onToggleInStock: (next: boolean) => void;
  inStockLabel?: string;
  locale?: StoreLocale;
}) {
  return (
    <div className="st st-filter-bar">
      <div className="st-filter-row">
        <div style={{ flex: '1 1 220px', position: 'relative' }}>
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder || (locale === 'fa' ? 'جستجو در محصولات…' : 'Search products…')}
            aria-label={searchPlaceholder || (locale === 'fa' ? 'جستجو' : 'Search')}
          />
        </div>
        <button
          type="button"
          className="st-stock-toggle"
          aria-pressed={inStockOnly}
          onClick={() => onToggleInStock(!inStockOnly)}
        >
          <Search width={14} height={14} aria-hidden="true" />
          <span>{inStockLabel || (locale === 'fa' ? 'فقط موجودها' : 'In stock only')}</span>
        </button>
      </div>
      <CategoryRail
        categories={categories}
        selectedId={selectedCategoryId || 'all'}
        allLabel={allLabel || (locale === 'fa' ? 'همه دسته‌ها' : 'All')}
        onSelect={(id) => onSelectCategory(id === 'all' ? '' : id)}
      />
    </div>
  );
}

export function StoreProductCard({
  product,
  currency = 'IRT',
  locale = 'fa',
  selectedVariantId,
  saved,
  saveLabel,
  onToggleSaved,
  onOpen,
  onAdd,
  onRequestQuote,
}: {
  product: StoreProductItem;
  currency?: string;
  locale?: StoreLocale;
  selectedVariantId?: string;
  saved?: boolean;
  saveLabel?: string;
  onToggleSaved?: () => void;
  onOpen?: () => void;
  onAdd: () => void;
  onRequestQuote?: () => void;
}) {
  const vars = product.variants ?? [];
  const activeVar = vars.find((v) => v.id === selectedVariantId) ?? vars[0] ?? null;
  const price = Number(activeVar?.price ?? product.basePrice ?? 0);
  const compareAt = activeVar?.compareAtPrice ?? product.compareAtPrice ?? null;
  const stockQty = activeVar ? activeVar.stockQty : product.effectiveStock;
  const stock = deriveStockBadge(
    { stockQty, soldOut: product.soldOut, allowBackorder: product.allowBackorder },
    locale,
  );
  const hasDiscount = compareAt !== null && Number(compareAt) > price;
  const mediaInner = product.imageUrl ? (
    <img src={product.imageUrl} alt={product.name} loading="lazy" width={400} height={300} />
  ) : (
    <span className="sf-card-fallback" aria-hidden="true">
      <Package width={28} height={28} />
    </span>
  );

  return (
    <article className={`st st-card ${stock.state === 'sold_out' ? 'is-sold-out' : ''}`}>
      <div className="st-card-media">
        {onOpen ? (
          <button
            type="button"
            className="st-card-media-btn"
            aria-label={product.name}
            onClick={onOpen}
          >
            {mediaInner}
          </button>
        ) : (
          mediaInner
        )}
        <span className={`st-card-overlay-pill bs-pill bs-pill--${stock.tone}`}>
          {stock.label}
        </span>
        {onToggleSaved && (
          <span className="sf-card-heart">
            <FavoriteButton saved={Boolean(saved)} label={saveLabel || product.name} onToggle={onToggleSaved} />
          </span>
        )}
      </div>
      <div className="st-card-body">
        <h3 className="st-card-title">
          {onOpen ? (
            <button type="button" className="st-card-title-btn" onClick={onOpen}>
              {product.name}
            </button>
          ) : (
            product.name
          )}
        </h3>
        {product.description && <p className="st-card-desc">{product.description}</p>}
        {vars.length > 0 && (
          <div style={{ fontSize: 11, color: 'var(--bs-muted)' }}>
            {formatDigits(vars.length, locale)} {locale === 'fa' ? 'تنوع' : 'variants'}
          </div>
        )}
        <div className="st-card-foot">
          <div className="st-price-row">
            {product.priceOnRequest ? (
              <span className="bs-pill bs-pill--accent">
                {locale === 'fa' ? 'استعلام قیمت' : 'Price on request'}
              </span>
            ) : (
              <>
                <span className="st-price">{formatMoney(price, { currency: currency || 'IRT', locale })}</span>
                {hasDiscount && (
                  <span className="st-price-compare">
                    {formatMoney(Number(compareAt), { currency: currency || 'IRT', locale })}
                  </span>
                )}
              </>
            )}
          </div>
          {product.priceOnRequest ? (
            <Button size="sm" variant="secondary" icon={<Sparkles width={14} height={14} />} onClick={onRequestQuote || onOpen}>
              {locale === 'fa' ? 'استعلام' : 'Quote'}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              icon={<Plus width={16} height={16} />}
              disabled={stock.state === 'sold_out'}
              onClick={onAdd}
              aria-label={locale === 'fa' ? `افزودن ${product.name}` : `Add ${product.name}`}
            />
          )}
        </div>
      </div>
    </article>
  );
}

export function StoreProductDetailSheet({
  open,
  onClose,
  product,
  currency = 'IRT',
  locale = 'fa',
  selectedVariantId,
  onSelectVariant,
  onAddToCart,
  onRequestQuote,
}: {
  open: boolean;
  onClose: () => void;
  product: StoreProductItem | null;
  currency?: string;
  locale?: StoreLocale;
  selectedVariantId?: string;
  onSelectVariant?: (variantId: string) => void;
  onAddToCart: (quantity: number) => void;
  onRequestQuote?: () => void;
}) {
  const [qty, setQty] = useState(1);
  if (!product) return null;

  const vars = product.variants ?? [];
  const activeVar = vars.find((v) => v.id === selectedVariantId) ?? vars[0] ?? null;
  const price = Number(activeVar?.price ?? product.basePrice ?? 0);
  const compareAt = activeVar?.compareAtPrice ?? product.compareAtPrice ?? null;
  const stockQty = activeVar ? activeVar.stockQty : product.effectiveStock;
  const stock = deriveStockBadge(
    { stockQty, soldOut: product.soldOut, allowBackorder: product.allowBackorder },
    locale,
  );
  const attrs = Object.entries(product.attributes ?? {});

  return (
    <HeroDrawer isOpen={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <HeroDrawer.Backdrop>
        <HeroDrawer.Content placement="bottom">
          <HeroDrawer.Dialog>
            <HeroDrawer.Handle />
            <HeroDrawer.CloseTrigger />
            <HeroDrawer.Header>
              <HeroDrawer.Heading>{product.name}</HeroDrawer.Heading>
            </HeroDrawer.Header>
            <HeroDrawer.Body>
      <div className="st" style={{ display: 'grid', gap: 14 }}>
        {product.imageUrl && (
          <img
            src={product.imageUrl}
            alt={product.name}
            style={{ inlineSize: '100%', aspectRatio: '16 / 10', objectFit: 'cover', borderRadius: 16 }}
          />
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="st-price-row">
            {!product.priceOnRequest && (
              <>
                <span className="st-price">{formatMoney(price, { currency: currency || 'IRT', locale })}</span>
                {compareAt !== null && Number(compareAt) > price && (
                  <span className="st-price-compare">
                    {formatMoney(Number(compareAt), { currency: currency || 'IRT', locale })}
                  </span>
                )}
              </>
            )}
          </div>
          <span className={`bs-pill bs-pill--${stock.tone}`}>{stock.label}</span>
        </div>
        {product.description && <p style={{ margin: 0, color: 'var(--bs-muted)', lineHeight: 1.6 }}>{product.description}</p>}

        {vars.length > 0 && (
          <div style={{ display: 'grid', gap: 8 }}>
            <strong style={{ fontSize: 13 }}>{locale === 'fa' ? 'انتخاب تنوع' : 'Choose variant'}</strong>
            <div className="st-variant-chips">
              {vars.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="st-variant-chip"
                  disabled={v.stockQty <= 0 && !product.allowBackorder}
                  aria-pressed={(activeVar?.id ?? '') === v.id}
                  onClick={() => onSelectVariant?.(v.id)}
                >
                  <span>{locale === 'fa' ? v.titleFa : v.titleEn || v.titleFa}</span>
                  <span style={{ opacity: 0.85 }}>
                    {formatMoney(v.price, { currency: currency || 'IRT', locale })}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {attrs.length > 0 && (
          <div style={{ display: 'grid', gap: 4, fontSize: 12, color: 'var(--bs-muted)' }}>
            {attrs.map(([k, v]) => (
              <div key={k}>
                <strong>{k}:</strong> {String(v)}
              </div>
            ))}
          </div>
        )}
      </div>
            </HeroDrawer.Body>
            <HeroDrawer.Footer>
              <div className="st" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, inlineSize: '100%', flexWrap: 'wrap' }}>
                {!product.priceOnRequest && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Button size="sm" variant="secondary" aria-label="-" onClick={() => setQty((n) => Math.max(1, n - 1))}>
                      <Minus width={14} height={14} />
                    </Button>
                    <strong style={{ minInlineSize: 24, textAlign: 'center' }}>{formatDigits(qty, locale)}</strong>
                    <Button size="sm" variant="secondary" aria-label="+" onClick={() => setQty((n) => n + 1)}>
                      <Plus width={14} height={14} />
                    </Button>
                  </div>
                )}
                {product.priceOnRequest ? (
                  <Button variant="primary" onClick={onRequestQuote}>
                    <Sparkles width={14} height={14} /> {locale === 'fa' ? 'درخواست استعلام قیمت' : 'Request quote'}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    disabled={stock.state === 'sold_out'}
                    onClick={() => {
                      onAddToCart(qty);
                      setQty(1);
                    }}
                  >
                    {locale === 'fa' ? 'افزودن به سبد' : 'Add to cart'} ·{' '}
                    {formatMoney(price * qty, { currency: currency || 'IRT', locale })}
                  </Button>
                )}
              </div>
            </HeroDrawer.Footer>
          </HeroDrawer.Dialog>
        </HeroDrawer.Content>
      </HeroDrawer.Backdrop>
    </HeroDrawer>
  );
}

export function StoreCheckoutForm({
  lines,
  onRemoveLine,
  onUpdateQty,
  subtotal,
  discountAmount = 0,
  shippingFee = 0,
  totalAmount,
  freeOverSubtotal = null,
  freeShippingRemaining = null,
  freeShippingProgressPct = 0,
  couponInput,
  onCouponInputChange,
  onApplyCoupon,
  customerName,
  onCustomerNameChange,
  customerPhone,
  onCustomerPhoneChange,
  city,
  onCityChange,
  street,
  onStreetChange,
  postalCode,
  onPostalCodeChange,
  zones,
  zoneId,
  onZoneChange,
  paymentMethod,
  onPaymentMethodChange,
  cardInfo,
  receiptUrl,
  onReceiptUrlChange,
  currency = 'IRT',
  locale = 'fa',
  submitting,
  onSubmit,
}: {
  lines: StoreCartLine[];
  onRemoveLine: (key: string) => void;
  onUpdateQty?: (key: string, nextQty: number) => void;
  subtotal: number;
  discountAmount?: number;
  shippingFee?: number;
  totalAmount: number;
  freeOverSubtotal?: number | null;
  freeShippingRemaining?: number | null;
  freeShippingProgressPct?: number;
  couponInput: string;
  onCouponInputChange: (v: string) => void;
  onApplyCoupon: () => void;
  customerName: string;
  onCustomerNameChange: (v: string) => void;
  customerPhone: string;
  onCustomerPhoneChange: (v: string) => void;
  city: string;
  onCityChange: (v: string) => void;
  street: string;
  onStreetChange: (v: string) => void;
  postalCode: string;
  onPostalCodeChange: (v: string) => void;
  zones: StoreShippingZone[];
  zoneId: string;
  onZoneChange: (v: string) => void;
  paymentMethod: 'cod' | 'card_to_card' | 'zarinpal';
  onPaymentMethodChange: (v: 'cod' | 'card_to_card' | 'zarinpal') => void;
  cardInfo?: { number: string; holder?: string } | null;
  receiptUrl: string;
  onReceiptUrlChange: (v: string) => void;
  currency?: string;
  locale?: StoreLocale;
  submitting?: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const money = (v: number) => formatMoney(v, { currency: currency || 'IRT', locale });
  return (
    <form className="st" onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
      {lines.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--bs-muted)' }}>
          {locale === 'fa' ? 'سبد خرید شما خالی است.' : 'Your cart is empty.'}
        </p>
      ) : (
        <div style={{ display: 'grid' }}>
          {lines.map((line) => (
            <div key={line.key} className="st-checkout-line">
              <div>
                <strong>{line.name}</strong>
                {line.variantLabel && (
                  <div style={{ fontSize: 11, color: 'var(--bs-muted)' }}>{line.variantLabel}</div>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {onUpdateQty && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Button size="sm" variant="ghost" type="button" onClick={() => onUpdateQty(line.key, Math.max(1, line.quantity - 1))}>
                      −
                    </Button>
                    <span>{formatDigits(line.quantity, locale)}</span>
                    <Button size="sm" variant="ghost" type="button" onClick={() => onUpdateQty(line.key, line.quantity + 1)}>
                      +
                    </Button>
                  </div>
                )}
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{money(line.unitPrice * line.quantity)}</span>
                <Button size="sm" variant="ghost" type="button" aria-label="Remove" onClick={() => onRemoveLine(line.key)}>
                  ×
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {lines.length > 0 && freeOverSubtotal !== null && (
        <div className="st-free-ship">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {freeShippingRemaining === 0 ? <CheckCircle2 width={15} height={15} /> : <Truck width={15} height={15} />}
            <span>
              {freeShippingRemaining === 0
                ? locale === 'fa' ? 'ارسال رایگان فعال شد!' : 'Free shipping unlocked!'
                : locale === 'fa'
                  ? `${money(freeShippingRemaining ?? 0)} تا ارسال رایگان`
                  : `${money(freeShippingRemaining ?? 0)} more for free shipping`}
            </span>
          </div>
          <Progress
            value={freeShippingProgressPct}
            label={locale === 'fa' ? 'پیشرفت ارسال رایگان' : 'Free shipping progress'}
          />
        </div>
      )}

      <div style={{ display: 'flex', gap: 6 }}>
        <Input
          placeholder={locale === 'fa' ? 'کد تخفیف' : 'Discount code'}
          value={couponInput}
          onChange={(e) => onCouponInputChange(e.target.value)}
        />
        <Button type="button" size="sm" variant="secondary" onClick={onApplyCoupon}>
          {locale === 'fa' ? 'اعمال' : 'Apply'}
        </Button>
      </div>

      <Field label={locale === 'fa' ? 'نام و نام خانوادگی' : 'Full name'}>
        <Input value={customerName} onChange={(e) => onCustomerNameChange(e.target.value)} required />
      </Field>
      <Field label={locale === 'fa' ? 'شماره تماس' : 'Phone'}>
        <Input dir="ltr" value={customerPhone} onChange={(e) => onCustomerPhoneChange(e.target.value)} required />
      </Field>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <Field label={locale === 'fa' ? 'شهر' : 'City'}>
          <Input value={city} onChange={(e) => onCityChange(e.target.value)} required />
        </Field>
        <Field label={locale === 'fa' ? 'کد پستی' : 'Postal code'}>
          <Input dir="ltr" value={postalCode} onChange={(e) => onPostalCodeChange(e.target.value)} />
        </Field>
      </div>
      <Field label={locale === 'fa' ? 'آدرس کامل پستی' : 'Street address'}>
        <Input value={street} onChange={(e) => onStreetChange(e.target.value)} required />
      </Field>

      {zones.length > 0 && (
        <Field label={locale === 'fa' ? 'محدوده ارسال' : 'Delivery zone'}>
          <ChthSelect
            value={zoneId}
            onChange={onZoneChange}
            options={zones.map((z) => ({ value: z.id, label: `${z.name} (${money(z.flatRate)})` }))}
          />
        </Field>
      )}

      <Field label={locale === 'fa' ? 'روش پرداخت' : 'Payment method'}>
        <ChthSelect
          value={paymentMethod}
          onChange={(v) => onPaymentMethodChange(v as 'cod' | 'card_to_card' | 'zarinpal')}
          options={[
            { value: 'cod', label: locale === 'fa' ? 'پرداخت در محل' : 'Cash on delivery' },
            { value: 'card_to_card', label: locale === 'fa' ? 'کارت به کارت' : 'Card to card' },
            { value: 'zarinpal', label: locale === 'fa' ? 'پرداخت آنلاین (زرین‌پال)' : 'Online (Zarinpal)' },
          ]}
        />
      </Field>

      {paymentMethod === 'card_to_card' && (
        <div style={{ display: 'grid', gap: 6, padding: 10, borderRadius: 10, border: '1px solid var(--bs-rule)', fontSize: 12 }}>
          {cardInfo?.number && (
            <strong dir="ltr">
              {cardInfo.number} {cardInfo.holder ? `(${cardInfo.holder})` : ''}
            </strong>
          )}
          <Input
            dir="ltr"
            placeholder={locale === 'fa' ? 'کد پیگیری یا لینک فیش' : 'Receipt ref or URL'}
            value={receiptUrl}
            onChange={(e) => onReceiptUrlChange(e.target.value)}
          />
        </div>
      )}

      {lines.length > 0 && (
        <div className="st-totals">
          <div className="st-totals-row">
            <span>{locale === 'fa' ? 'جمع کالاها' : 'Subtotal'}</span>
            <span>{money(subtotal)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="st-totals-row" style={{ color: 'var(--bs-positive)' }}>
              <span>{locale === 'fa' ? 'تخفیف' : 'Discount'}</span>
              <span>−{money(discountAmount)}</span>
            </div>
          )}
          <div className="st-totals-row">
            <span>{locale === 'fa' ? 'هزینه ارسال' : 'Shipping'}</span>
            <span>{money(shippingFee)}</span>
          </div>
          <div className="st-totals-row st-totals-grand">
            <span>{locale === 'fa' ? 'مبلغ قابل پرداخت' : 'Total'}</span>
            <span>{money(totalAmount)}</span>
          </div>
        </div>
      )}

      <Button variant="primary" type="submit" disabled={lines.length === 0} loading={submitting}>
        {locale === 'fa' ? 'ثبت نهایی سفارش' : 'Place order'}
      </Button>
    </form>
  );
}

export function StoreOrderTrackingTimeline({
  trackingCode,
  orderNumber,
  customerName,
  createdAt,
  status,
  carrier,
  trackingNumber,
  items,
  totalAmount,
  currency = 'IRT',
  locale = 'fa',
  onBack,
}: {
  trackingCode: string;
  orderNumber?: string;
  customerName?: string;
  createdAt?: string;
  status: string;
  carrier?: string;
  trackingNumber?: string;
  items: { key: string; name: string; quantity: number; itemTotal: number }[];
  totalAmount: number;
  currency?: string;
  locale?: StoreLocale;
  onBack?: () => void;
}) {
  const money = (v: number) => formatMoney(v, { currency: currency || 'IRT', locale });
  const steps = fulfillmentStatusSteps(status, locale).map((s) => ({
    label: s.label,
    active: s.active || s.done,
  }));

  return (
    <div className="st">
      <OrderTrackingView
        title={locale === 'fa' ? 'پیگیری سفارش' : 'Order tracking'}
        code={trackingCode}
        steps={steps}
        items={items.map((it) => ({
          key: it.key,
          name: it.name,
          qtyLabel: formatDigits(it.quantity, locale),
          totalLabel: money(it.itemTotal),
        }))}
        totalLabel={`${locale === 'fa' ? 'جمع کل' : 'Total'}: ${money(totalAmount)}`}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBlockStart: 12 }}>
          <div style={{ fontSize: 12, color: 'var(--bs-muted)' }}>
            {[orderNumber, customerName, createdAt ? `${formatDisplayDate(createdAt, locale)} · ${formatTime24h(createdAt, 'Asia/Tehran', locale)}` : '']
              .filter(Boolean)
              .join(' · ')}
          </div>
          {(carrier || trackingNumber) && (
            <span className="bs-pill bs-pill--accent" dir="ltr">
              {[carrier, trackingNumber].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
        {onBack && (
          <div style={{ marginBlockStart: 12 }}>
            <Button size="sm" variant="secondary" onClick={onBack}>
              {locale === 'fa' ? 'بازگشت به فروشگاه' : 'Back to store'}
            </Button>
          </div>
        )}
      </OrderTrackingView>
    </div>
  );
}

export function StoreFulfillmentCard({
  order,
  carrier,
  trackingNumber,
  onCarrierChange,
  onTrackingChange,
  onPack,
  onShip,
  onDeliver,
  onPrintLabel,
  locale = 'fa',
}: {
  order: StoreFulfillmentOrder;
  carrier: string;
  trackingNumber: string;
  onCarrierChange: (v: string) => void;
  onTrackingChange: (v: string) => void;
  onPack: () => void;
  onShip: () => void;
  onDeliver: () => void;
  onPrintLabel: () => void;
  locale?: StoreLocale;
}) {
  const tone =
    order.fulfillmentStatus === 'delivered'
      ? 'positive'
      : order.fulfillmentStatus === 'shipped'
        ? 'accent'
        : order.fulfillmentStatus === 'packing'
          ? 'warning'
          : 'neutral';

  return (
    <div className="st st-fulfill-card">
      <div className="st-fulfill-head">
        <div>
          <strong>{order.orderNumber}</strong> · {order.customerName}
          <div style={{ fontSize: 12, color: 'var(--bs-muted)', marginBlockStart: 2 }}>
            <span dir="ltr">{order.trackingCode}</span> ·{' '}
            {formatMoney(order.totalAmount, { currency: order.currency || 'IRT', locale })} ·{' '}
            {formatDisplayDate(order.createdAt, locale)} · {formatTime24h(order.createdAt, 'Asia/Tehran', locale)}
          </div>
          {order.addressText && (
            <div style={{ fontSize: 12, color: 'var(--bs-muted)', marginBlockStart: 4 }}>
              {order.addressText}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className={`bs-pill bs-pill--${tone}`}>
            {fulfillmentStatusLabel(order.fulfillmentStatus, locale)}
          </span>
          <Button size="sm" variant="ghost" aria-label={locale === 'fa' ? 'چاپ برچسب' : 'Print label'} onClick={onPrintLabel}>
            <Printer width={14} height={14} />
          </Button>
        </div>
      </div>

      <div className="st-fulfill-actions">
        <Input
          value={carrier}
          onChange={(e) => onCarrierChange(e.target.value)}
          placeholder={locale === 'fa' ? 'پست / تیپاکس' : 'Carrier'}
          style={{ maxInlineSize: 150 }}
        />
        <Input
          dir="ltr"
          value={trackingNumber}
          onChange={(e) => onTrackingChange(e.target.value)}
          placeholder={locale === 'fa' ? 'کد رهگیری مرسوله' : 'Carrier tracking #'}
          style={{ maxInlineSize: 200 }}
        />
        <Button size="sm" variant="secondary" onClick={onPack}>
          {locale === 'fa' ? 'بسته‌بندی' : 'Pack'}
        </Button>
        <Button size="sm" variant="primary" icon={<Truck width={14} height={14} />} onClick={onShip}>
          {locale === 'fa' ? 'ثبت ارسال' : 'Ship'}
        </Button>
        <Button size="sm" variant="secondary" onClick={onDeliver}>
          {locale === 'fa' ? 'تحویل شد' : 'Delivered'}
        </Button>
      </div>
    </div>
  );
}
