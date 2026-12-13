import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, KitEmptyState, KitProgress, Notice, Select, useLocale } from '@chth/ui';
import { CheckCircle2, MessageCircle, Search, ShoppingBag, Sparkles, Truck } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { calculateStoreCheckout } from '../src/checkout.ts';
import { formatDigits, formatJalaliDateTime, formatToman } from '../src/persian.ts';
import { storeRepo } from './repo.ts';

interface CartEntry {
  product: Record<string, any>;
  variant?: Record<string, any> | null;
  quantity: number;
}

const CART_STORAGE_KEY = 'chth_store_cart_v1';

export default function StorePublicPanel({
  currency = 'تومان',
  whatsappNumber = '',
  telegramUsername = '',
  trackCodeParam,
  onNavigate,
}: {
  currency?: string;
  whatsappNumber?: string;
  telegramUsername?: string;
  trackCodeParam?: string;
  onNavigate?: (path: string) => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;

  const [products, setProducts] = useState<Record<string, any>[]>([]);
  const [categories, setCategories] = useState<Record<string, any>[]>([]);
  const [zones, setZones] = useState<Record<string, any>[]>([]);
  const [settings, setSettings] = useState<Record<string, any> | null>(null);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<Record<string, string>>({});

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
  }, [cart]);

  useEffect(() => {
    void storeRepo.listCategories().then((r) => setCategories(r.categories ?? [])).catch(() => {});
    void storeRepo.listZones().then((r) => {
      const z = r.data ?? [];
      setZones(z);
      if (z[0]?.id) setZoneId(z[0].id);
    }).catch(() => {});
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
    shippingZone: activeZone ? { id: activeZone.id, name: activeZone.name, flat_rate: Number(activeZone.flat_rate || 0), free_over_subtotal: activeZone.free_over_subtotal } : null,
  });
  const totals = quote ?? fallbackTotals;

  const addToCart = (product: Record<string, any>) => {
    const vars = Array.isArray(product.variants) ? product.variants : [];
    const chosenVarId = selectedVariantByItem[product.id] || vars[0]?.id;
    const variant = vars.find((v: Record<string, any>) => v.id === chosenVarId) ?? null;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id && (c.variant?.id ?? null) === (variant?.id ?? null));
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { product, variant, quantity: 1 }];
    });
  };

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
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (trackCodeParam && tracked?.order) {
    return (
      <Card
        title={`${t['store.track_order']} · ${tracked.order.tracking_code}`}
        action={<Button size="sm" variant="ghost" onClick={() => onNavigate?.('/store')}>{lang === 'fa' ? 'بازگشت به فروشگاه' : 'Back to Store'}</Button>}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong>{tracked.order.order_number}</strong> · {tracked.order.customer_name}
              <div style={{ fontSize: 12, opacity: 0.75 }}>{formatJalaliDateTime(tracked.order.created_at, lang)}</div>
            </div>
            <Badge tone="accent">{tracked.order.fulfillment_status || tracked.order.status}</Badge>
          </div>
          {tracked.items.map((it) => (
            <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid var(--chth-line)', paddingBlock: 6 }}>
              <span>{formatDigits(it.quantity, lang)}× {it.item_name}</span>
              <span>{formatToman(it.item_total, lang, tracked.order.currency || currency)}</span>
            </div>
          ))}
          <div style={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
            <span>{lang === 'fa' ? 'جمع کل' : 'Total'}</span>
            <span>{formatToman(tracked.order.total_amount, lang, tracked.order.currency || currency)}</span>
          </div>
        </div>
      </Card>
    );
  }

  const waNum = (settings?.whatsapp_number || whatsappNumber || '').replace(/[^\d]/g, '');
  const tgUser = (settings?.telegram_username || telegramUsername || '').replace(/^@/, '');

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {err && <Notice tone="danger">{err}</Notice>}
      {rfqMsg && <Notice tone="success">{rfqMsg}</Notice>}

      {orderPlaced && (
        <Notice tone="success">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span>
              <strong>{lang === 'fa' ? 'سفارش ثبت شد:' : 'Order placed:'}</strong> {orderPlaced.order_number} ·{' '}
              <code>{orderPlaced.tracking_code}</code>
            </span>
            <Button size="sm" variant="secondary" onClick={() => onNavigate?.(`/store/track/${orderPlaced.tracking_code}`)}>
              {t['store.track_order']}
            </Button>
          </div>
        </Notice>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <div style={{ flex: '999 1 480px', minWidth: 0, display: 'grid', gap: 16 }}>
          {/* Search & filters */}
          <Card title={t.title} action={<ShoppingBag width={18} height={18} />}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ flex: '1 1 200px', position: 'relative' }}>
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t['store.search_placeholder']}
                />
              </div>
              <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} style={{ maxWidth: 180 }}>
                <option value="">{t['store.all_categories']}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} />
                {t['store.in_stock_only']}
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              {products.map((prod) => {
                const vars: Record<string, any>[] = Array.isArray(prod.variants) ? prod.variants : [];
                const activeVarId = selectedVariantByItem[prod.id] || vars[0]?.id;
                const activeVar = vars.find((v) => v.id === activeVarId) ?? null;
                const displayPrice = Number(activeVar?.price ?? prod.base_price ?? 0);
                const attrEntries = Object.entries(prod.attributes ?? {});

                return (
                  <div key={prod.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 10 }}>
                    {prod.image_url && (
                      <img src={prod.image_url} alt={prod.name} style={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 8 }} />
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 8 }}>
                      <strong>{prod.name}</strong>
                      {prod.price_on_request ? (
                        <Badge tone="accent">{t['store.price_on_request']}</Badge>
                      ) : (
                        <Badge tone="accent">{formatToman(displayPrice, lang, currency)}</Badge>
                      )}
                    </div>

                    {prod.description && <p style={{ margin: 0, fontSize: 12, opacity: 0.78 }}>{prod.description}</p>}

                    {attrEntries.length > 0 && (
                      <div style={{ fontSize: 11, opacity: 0.75, display: 'grid', gap: 2 }}>
                        {attrEntries.slice(0, 3).map(([k, v]) => (
                          <div key={k}><strong>{k}:</strong> {String(v)}</div>
                        ))}
                      </div>
                    )}

                    {vars.length > 0 && (
                      <Select
                        value={activeVarId || ''}
                        onChange={(e) => setSelectedVariantByItem((p) => ({ ...p, [prod.id]: e.target.value }))}
                      >
                        {vars.map((v) => (
                          <option key={v.id} value={v.id}>
                            {lang === 'fa' ? v.title_fa : v.title_en || v.title_fa} ({formatDigits(v.stock_qty, lang)})
                          </option>
                        ))}
                      </Select>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 12, opacity: 0.75 }}>
                        {prod.sold_out ? t['store.sold_out'] : prod.allow_backorder && prod.effective_stock <= 0 ? t['store.backorder'] : `${formatDigits(prod.effective_stock, lang)}`}
                      </span>
                      {prod.price_on_request ? (
                        <Button size="sm" variant="secondary" onClick={() => setRfqItem(prod)}>
                          <Sparkles width={14} height={14} /> {t['store.request_quote']}
                        </Button>
                      ) : (
                        <Button variant="primary" size="sm" disabled={prod.sold_out} onClick={() => addToCart(prod)}>
                          {t['store.add_to_cart']}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {products.length === 0 && (
              <KitEmptyState locale={locale} compact title={t.title} text={lang === 'fa' ? 'کالایی یافت نشد.' : 'No matching products found.'} />
            )}
          </Card>

          {rfqItem && (
            <Card title={`${t['store.request_quote']} · ${rfqItem.name}`} action={<Button size="sm" variant="ghost" onClick={() => setRfqItem(null)}>×</Button>}>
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
                  <Input placeholder={lang === 'fa' ? 'نام' : 'Name'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
                  <Input dir="ltr" placeholder="0912..." value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button variant="primary" type="submit" size="sm">{t['store.request_quote']}</Button>
                  {waNum && (
                    <a
                      href={`https://wa.me/${waNum}?text=${encodeURIComponent(`سلام، استعلام قیمت ${rfqItem.name}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="chth-btn chth-btn--outline chth-btn--sm"
                      style={{ textDecoration: 'none' }}
                    >
                      <MessageCircle width={14} height={14} /> WhatsApp
                    </a>
                  )}
                  {tgUser && (
                    <a
                      href={`https://t.me/${tgUser}?text=${encodeURIComponent(`استعلام قیمت ${rfqItem.name}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="chth-btn chth-btn--outline chth-btn--sm"
                      style={{ textDecoration: 'none' }}
                    >
                      Telegram
                    </a>
                  )}
                </div>
              </form>
            </Card>
          )}
        </div>

        {/* Sidebar Cart & Checkout */}
        <div style={{ flex: '1 1 300px', minWidth: 0, display: 'grid', gap: 14 }}>
          <Card title={t['store.cart_title']} action={<Badge>{formatDigits(cart.reduce((s, c) => s + c.quantity, 0), lang)}</Badge>}>
            <form onSubmit={(e) => void handleCheckout(e)} style={{ display: 'grid', gap: 12 }}>
              {cart.map((c, idx) => (
                <div key={`${c.product.id}-${c.variant?.id ?? 'base'}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <div>
                    <strong>{c.product.name}</strong>
                    {c.variant && <div style={{ fontSize: 11, opacity: 0.7 }}>{c.variant.title_fa}</div>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{formatToman((c.variant?.price ?? c.product.base_price) * c.quantity, lang, currency)}</span>
                    <button
                      type="button"
                      onClick={() => setCart((p) => p.filter((_, i) => i !== idx))}
                      style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', opacity: 0.6 }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}

              {cart.length === 0 && <div style={{ fontSize: 13, opacity: 0.7 }}>{t['store.empty_cart']}</div>}

              {cart.length > 0 && totals.freeOverSubtotal !== null && (
                <div style={{ display: 'grid', gap: 6, padding: 10, borderRadius: 10, background: 'rgba(16,185,129,0.08)', fontSize: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {totals.freeShippingRemaining === 0 ? <CheckCircle2 width={15} height={15} /> : <Truck width={15} height={15} />}
                    <span>
                      {totals.freeShippingRemaining === 0
                        ? t['store.free_shipping_unlocked']
                        : `${t['store.free_shipping_more']} ${formatToman(totals.freeShippingRemaining || 0, lang, currency)}`}
                    </span>
                  </div>
                  <KitProgress value={totals.freeShippingProgressPct} max={100} locale={locale} />
                </div>
              )}

              <div style={{ display: 'flex', gap: 6 }}>
                <Input placeholder={t['store.coupon_code']} value={couponInput} onChange={(e) => setCouponInput(e.target.value)} />
                <Button type="button" size="sm" variant="secondary" onClick={() => setAppliedCoupon(couponInput.trim())}>
                  {t['store.apply']}
                </Button>
              </div>

              <Field label={lang === 'fa' ? 'نام و نام خانوادگی' : 'Full name'}>
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              </Field>
              <Field label={lang === 'fa' ? 'تلفن تماس' : 'Phone'}>
                <Input dir="ltr" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required />
              </Field>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <Input placeholder={lang === 'fa' ? 'شهر' : 'City'} value={city} onChange={(e) => setCity(e.target.value)} required />
                <Input dir="ltr" placeholder={lang === 'fa' ? 'کد پستی' : 'Postal code'} value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
              </div>
              <Input placeholder={lang === 'fa' ? 'آدرس کامل پستی' : 'Street address'} value={street} onChange={(e) => setStreet(e.target.value)} required />

              {zones.length > 0 && (
                <Field label={t['store.shipping_zone']}>
                  <Select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} ({formatToman(Number(z.flat_rate || 0), lang, currency)})
                      </option>
                    ))}
                  </Select>
                </Field>
              )}

              <Field label={t['store.payment_method']}>
                <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'cod' | 'card_to_card' | 'zarinpal')}>
                  <option value="cod">{t['store.method_cod']}</option>
                  <option value="card_to_card">{t['store.method_card_to_card']}</option>
                  <option value="zarinpal">{t['store.method_zarinpal']}</option>
                </Select>
              </Field>

              {paymentMethod === 'card_to_card' && (
                <div style={{ display: 'grid', gap: 6, fontSize: 12, padding: 10, borderRadius: 8, border: '1px solid var(--chth-line)' }}>
                  {settings?.card_to_card_number && (
                    <div dir="ltr" style={{ fontWeight: 700 }}>{settings.card_to_card_number} ({settings.card_to_card_holder})</div>
                  )}
                  <Input dir="ltr" placeholder={lang === 'fa' ? 'لینک یا کد پیگیری فیش واریزی' : 'Receipt link or ref'} value={receiptUrl} onChange={(e) => setReceiptUrl(e.target.value)} />
                </div>
              )}

              {cart.length > 0 && (
                <div style={{ borderTop: '1px solid var(--chth-line)', paddingTop: 10, display: 'grid', gap: 4, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'fa' ? 'جمع کل کالاها' : 'Subtotal'}</span>
                    <span>{formatToman(totals.subtotal, lang, currency)}</span>
                  </div>
                  {totals.discountAmount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--chth-success, #10b981)' }}>
                      <span>{lang === 'fa' ? 'تخفیف' : 'Discount'}</span>
                      <span>-{formatToman(totals.discountAmount, lang, currency)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{lang === 'fa' ? 'هزینه ارسال' : 'Shipping'}</span>
                    <span>{formatToman(totals.shippingFee, lang, currency)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15 }}>
                    <span>{lang === 'fa' ? 'مبلغ قابل پرداخت' : 'Total'}</span>
                    <span>{formatToman(totals.totalAmount, lang, currency)}</span>
                  </div>
                </div>
              )}

              <Button variant="primary" type="submit" disabled={cart.length === 0} loading={submitting}>
                {t['store.submit_order']}
              </Button>
            </form>
          </Card>

          <Card title={t['store.track_order']} action={<Search width={16} height={16} />}>
            <div style={{ display: 'flex', gap: 6 }}>
              <Input dir="ltr" placeholder="TRK-..." value={trackLookup} onChange={(e) => setTrackLookup(e.target.value)} />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (trackLookup.trim()) onNavigate?.(`/store/track/${trackLookup.trim()}`);
                }}
              >
                {t['store.track_order']}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
