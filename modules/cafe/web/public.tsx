import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, KitEmptyState, Notice, Select, useLocale } from '@chth/ui';
import { Bell, CheckCircle2, Coffee, Search, ShoppingBag, Star } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { formatJalaliDate, formatToman, normalizeSearchText, toPersianDigits } from '../src/logic.ts';
import { cafeRepo } from './repo.ts';

// Keep logic self-contained without missing helper name errors
void normalizeSearchText;

export default function CafePublicPanel({
  trackCodeParam,
  tableIdParam,
  onNavigate,
}: {
  trackCodeParam?: string;
  tableIdParam?: string;
  onNavigate?: (path: string) => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;

  const [branches, setBranches] = useState<Record<string, any>[]>([]);
  const [branchId, setBranchId] = useState('main');
  const [categories, setCategories] = useState<Record<string, any>[]>([]);
  const [items, setItems] = useState<Record<string, any>[]>([]);
  const [slots, setSlots] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [cart, setCart] = useState<{ item: Record<string, any>; quantity: number }[]>([]);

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

  const [trackInput, setTrackInput] = useState(trackCodeParam || '');
  const [tracked, setTracked] = useState<{ order: Record<string, any>; items: Record<string, any>[]; tickets: Record<string, any>[] } | null>(null);
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  const digits = (v: string | number) => (lang === 'fa' ? toPersianDigits(v) : String(v));

  const loadMenu = async (b = branchId, q = query) => {
    const [menuRes, slotsRes] = await Promise.all([
      cafeRepo.getMenu(b, q).catch(() => ({ branches: [], categories: [], items: [] })),
      cafeRepo.getSlots(b).catch(() => ({ slots: [] })),
    ]);
    setBranches(menuRes.branches ?? []);
    setCategories(menuRes.categories ?? []);
    setItems(menuRes.items ?? []);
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

  const filteredItems = items.filter((item) => selectedCategory === 'all' || item.category_id === selectedCategory);
  const subtotal = cart.reduce((s, c) => s + Number(c.item.effective_price ?? c.item.base_price ?? 0) * c.quantity, 0);
  const zoneObj = zones.find((z) => z.name === deliveryZone);
  const shippingFee =
    fulfillment === 'delivery' && zoneObj
      ? zoneObj.freeOver && subtotal >= zoneObj.freeOver
        ? 0
        : Number(zoneObj.fee || 0)
      : 0;
  const total = subtotal + shippingFee;

  const addToCart = (item: Record<string, any>) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      return [...prev, { item, quantity: 1 }];
    });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError(null);
    setOrderNotice(null);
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
        customer_name: customerName || 'Guest',
        items: cart.map((c) => ({ catalog_item_id: c.item.id, quantity: c.quantity })),
      });
      setCart([]);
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
      setOrderError(err instanceof Error ? err.message : 'Order failed');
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

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
      <div style={{ flex: '999 1 480px', minWidth: 0, display: 'grid', gap: 18 }}>
        <Card
          title={t.public_menu}
          subtitle={activeBranch ? `${activeBranch.name} · ${activeBranch.address || 'چندشعبه فعال'}` : undefined}
          action={<Coffee width={18} height={18} />}
        >
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
              {branches.length > 0 && (
                <Field label={t.branch}>
                  <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <Field label={lang === 'fa' ? 'جستجو' : 'Search'}>
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.search_menu}
                  />
                </Field>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void handleCall('waiter')}>
                <Bell width={14} height={14} /> {t.call_waiter}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleCall('bill')}>
                {t.request_bill}
              </Button>
            </div>
            {callNotice && <Notice tone="success">{callNotice}</Notice>}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button size="sm" variant={selectedCategory === 'all' ? 'primary' : 'ghost'} onClick={() => setSelectedCategory('all')}>
                {lang === 'fa' ? 'همه دسته‌ها' : 'All Categories'}
              </Button>
              {categories.map((c) => (
                <Button
                  key={c.id}
                  size="sm"
                  variant={selectedCategory === c.id ? 'primary' : 'ghost'}
                  onClick={() => setSelectedCategory(c.id)}
                >
                  {c.name}
                </Button>
              ))}
            </div>

            {filteredItems.length === 0 ? (
              <KitEmptyState
                title={lang === 'fa' ? 'آیتمی یافت نشد' : 'No menu items found'}
                description={lang === 'fa' ? 'فیلتر یا عبارت جستجو را تغییر دهید.' : 'Try changing filters or search query.'}
              />
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 12 }}>
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: '1px solid var(--chth-line)',
                      display: 'grid',
                      gap: 8,
                      opacity: item.is_available ? 1 : 0.6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong>{item.name}</strong>
                      <Badge tone={item.is_available ? 'accent' : 'danger'}>
                        {item.is_available ? formatToman(item.effective_price, lang) : t.sold_out}
                      </Badge>
                    </div>
                    {item.description && <p style={{ margin: 0, fontSize: 12, opacity: 0.78 }}>{item.description}</p>}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, opacity: 0.7 }}>{item.station || 'bar'}</span>
                      <Button variant="primary" size="sm" disabled={!item.is_available} onClick={() => addToCart(item)}>
                        {t.add_to_order}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Order Tracking & Review */}
        <Card title={t.track_order} action={<Search width={18} height={18} />}>
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Input
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder={lang === 'fa' ? 'کد پیگیری مثلاً CF-123ABC' : 'Tracking code e.g. CF-123ABC'}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void cafeRepo.trackOrder(trackInput.trim()).then(setTracked).catch(() => setTracked(null))}
              >
                {t.track_order}
              </Button>
            </div>
            {tracked && (
              <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <strong>{tracked.order.tracking_code} · {tracked.order.fulfillment_type}</strong>
                  <Badge tone="success">{tracked.order.status}</Badge>
                </div>
                <div style={{ fontSize: 12, opacity: 0.8 }}>{formatJalaliDate(tracked.order.created_at, lang)}</div>
                {tracked.items.map((it) => (
                  <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>{it.item_name} × {digits(it.quantity)}</span>
                    <span>{formatToman(it.item_total, lang)}</span>
                  </div>
                ))}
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
                        setReviewNotice(lang === 'fa' ? 'سپاس از ثبت بازخورد شما!' : 'Thank you for your review!');
                        setReviewComment('');
                      });
                  }}
                  style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: '1px solid var(--chth-line)' }}
                >
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <Star width={14} height={14} /> {t.reviews}
                  </strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {[1, 2, 3, 4, 5].map((r) => (
                      <Button key={r} type="button" size="sm" variant={rating === r ? 'primary' : 'ghost'} onClick={() => setRating(r)}>
                        {digits(r)}★
                      </Button>
                    ))}
                  </div>
                  <Input
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={lang === 'fa' ? 'نظر شما درباره نوشیدنی و سرویس...' : 'Share feedback on drinks & service...'}
                  />
                  <Button variant="primary" size="sm" type="submit">{t.submit_review}</Button>
                  {reviewNotice && <Notice tone="success">{reviewNotice}</Notice>}
                </form>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Cart & Checkout */}
      <div style={{ flex: '1 1 300px', minWidth: 0 }}>
        <Card title={t.your_order} subtitle={digits(cart.reduce((s, c) => s + c.quantity, 0))} action={<ShoppingBag width={18} height={18} />}>
          <form onSubmit={handlePlaceOrder} style={{ display: 'grid', gap: 12 }}>
            {orderNotice && <Notice tone="success">{orderNotice}</Notice>}
            {orderError && <Notice tone="danger">{orderError}</Notice>}

            {cart.length === 0 ? (
              <KitEmptyState
                title={lang === 'fa' ? 'سفارش خالی است' : 'Cart is empty'}
                description={lang === 'fa' ? 'از منو نوشیدنی یا خوراکی اضافه کنید.' : 'Add drinks or food from the menu.'}
              />
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>
                {cart.map((c) => (
                  <div key={c.item.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>{digits(c.quantity)}× {c.item.name}</span>
                    <span>{formatToman(Number(c.item.effective_price ?? c.item.base_price) * c.quantity, lang)}</span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['dine_in', 'pickup', 'delivery'] as const).map((mode) => (
                <Button key={mode} type="button" size="sm" variant={fulfillment === mode ? 'primary' : 'secondary'} onClick={() => setFulfillment(mode)}>
                  {t[mode]}
                </Button>
              ))}
            </div>

            {fulfillment === 'dine_in' && (
              <Field label={lang === 'fa' ? 'شماره میز' : 'Table Label'}>
                <Input value={tableId} onChange={(e) => setTableId(e.target.value)} placeholder="T1" />
              </Field>
            )}

            {fulfillment === 'delivery' && (
              <>
                {zones.length > 0 && (
                  <Field label={t.delivery_zone}>
                    <Select value={deliveryZone} onChange={(e) => setDeliveryZone(e.target.value)}>
                      {zones.map((z) => (
                        <option key={z.name} value={z.name}>
                          {z.name} ({formatToman(z.fee, lang)})
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
                <Field label={t.delivery_address}>
                  <Input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} required />
                </Field>
              </>
            )}

            {slots.length > 0 && (
              <Field label={t.pickup_slot}>
                <Select value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)}>
                  <option value="">{lang === 'fa' ? 'فوری (در سریع‌ترین زمان)' : 'ASAP'}</option>
                  {slots.slice(0, 12).map((s) => (
                    <option key={s} value={s}>
                      {digits(s)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            <Field label={lang === 'fa' ? 'شماره موبایل (ورود سریع OTP / باشگاه)' : 'Phone (OTP Login / Club)'}>
              <div style={{ display: 'flex', gap: 6 }}>
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="09120000000" />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => void cafeRepo.requestOtp(customerPhone).then((r) => setOtpDevHint(r.dev_code || null))}
                >
                  OTP
                </Button>
              </div>
            </Field>

            {otpDevHint && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <Input value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder={`Code: ${otpDevHint}`} />
                <Button variant="primary"
                  type="button"
                  size="sm"
                  onClick={() =>
                    void cafeRepo.verifyOtp(customerPhone, otpCode, customerName).then((r) => {
                      setMemberInfo(r.member);
                      setOtpDevHint(null);
                    })
                  }
                >
                  {lang === 'fa' ? 'تأیید' : 'Verify'}
                </Button>
              </div>
            )}

            {memberInfo && (
              <Notice tone="success">
                <CheckCircle2 width={14} height={14} />{' '}
                {lang === 'fa' ? `عضو باشگاه (${memberInfo.tier}) · ${digits(memberInfo.stamps)} استمپ` : `Club member (${memberInfo.tier}) · ${memberInfo.stamps} stamps`}
              </Notice>
            )}

            <Field label={lang === 'fa' ? 'نام مشتری' : 'Customer Name'}>
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </Field>

            <Field label={lang === 'fa' ? 'روش پرداخت' : 'Payment Method'}>
              <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'branch' | 'cod' | 'card_to_card')}>
                <option value="branch">{t.payment_branch}</option>
                <option value="cod">{t.payment_cod}</option>
                <option value="card_to_card">{t.payment_card_to_card}</option>
              </Select>
            </Field>

            <div style={{ borderTop: '1px solid var(--chth-line)', paddingTop: 10, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
              <span>{lang === 'fa' ? 'مبلغ قابل پرداخت' : 'Total'}</span>
              <span>{formatToman(total, lang)}</span>
            </div>

            <Button variant="primary" type="submit" disabled={cart.length === 0}>
              {t.place_order}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
