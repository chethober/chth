import React, { useState } from 'react';
import {
  BookingAgendaTimeline,
  BookingCalendar,
  BookingConfirmationCard,
  BookingDateStrip,
  BookingManageCard,
  BookingServiceList,
  BookingStaffPicker,
  BookingSummarySheet,
  BookingTimeSlotGrid,
  Button,
  Card,
  CatalogItemCard,
  CatalogItemDrawer,
  StoreCheckoutForm,
  StoreFilterBar,
  StoreFulfillmentCard,
  StoreOrderTrackingTimeline,
  deriveStockBadge,
  formatMoney,
  type BookingServiceItem,
  type BookingStaffMember,
  type BookingTimeSlot,
  type BookingTimelineItem,
  type StoreProductItem,
} from '../index.ts';
import { formatDigits, formatDisplayDate } from '../jalali.ts';

export function BookingShowcase({ locale }: { locale: 'fa' | 'en' }) {
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(['svc-1']);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('st-1');
  const [selectedDate, setSelectedDate] = useState('2026-12-24');
  const [selectedSlot, setSelectedSlot] = useState('2026-12-24T10:30:00Z');
  const [summaryOpen, setSummaryOpen] = useState(false);

  const services: BookingServiceItem[] = [
    {
      id: 'svc-1',
      name: locale === 'fa' ? 'اصلاح و استایل' : 'Haircut & Style',
      description: locale === 'fa' ? 'مشاوره، شستشو و استایل کامل' : 'Consultation, wash, and finish',
      durationMinutes: 45,
      basePrice: 650000,
    },
    {
      id: 'svc-2',
      name: locale === 'fa' ? 'ماساژ ریلکسیشن' : 'Relaxation Massage',
      description: locale === 'fa' ? 'جلسه ۶۰ دقیقه‌ای در اتاق آرام' : '60-minute quiet room session',
      durationMinutes: 60,
      basePrice: 1200000,
    },
  ];

  const staff: BookingStaffMember[] = [
    { id: 'st-1', name: locale === 'fa' ? 'سارا نمونه' : 'Sara Sample', role: locale === 'fa' ? 'متخصص ارشد' : 'Senior stylist' },
    { id: 'st-2', name: locale === 'fa' ? 'امیر نمونه' : 'Amir Sample', role: locale === 'fa' ? 'تراپیست' : 'Therapist' },
  ];

  const slots: BookingTimeSlot[] = [
    { startAt: '2026-12-24T09:00:00Z', available: true },
    { startAt: '2026-12-24T10:30:00Z', available: true },
    { startAt: '2026-12-24T12:00:00Z', available: false },
    { startAt: '2026-12-24T14:00:00Z', available: true, held: true },
  ];

  const agenda: BookingTimelineItem[] = [
    {
      id: 'bk-1',
      customerName: locale === 'fa' ? 'مریم نمونه' : 'Maryam Sample',
      customerPhone: '09120001122',
      serviceName: services[0]!.name,
      staffName: staff[0]!.name,
      startAt: '2026-12-24T09:00:00Z',
      endAt: '2026-12-24T09:45:00Z',
      status: 'confirmed',
    },
    {
      id: 'bk-2',
      customerName: locale === 'fa' ? 'رضا نمونه' : 'Reza Sample',
      serviceName: services[1]!.name,
      staffName: staff[1]!.name,
      startAt: '2026-12-24T11:00:00Z',
      endAt: '2026-12-24T12:00:00Z',
      status: 'checked_in',
    },
  ];

  const pickedServices = services.filter((s) => selectedServiceIds.includes(s.id));
  const total = pickedServices.reduce((acc, s) => acc + s.basePrice, 0);

  return (
    <div className="sf" style={{ minBlockSize: 'auto', padding: 0, background: 'transparent' }}>
      <div className="bk" style={{ display: 'grid', gap: 18, maxInlineSize: 1080, marginInline: 'auto' }}>
        <Card title={locale === 'fa' ? 'خدمات قابل رزرو' : 'Bookable services'}>
          <BookingServiceList
            services={services}
            selectedIds={selectedServiceIds}
            currency="IRT"
            locale={locale}
            onToggle={(id) =>
              setSelectedServiceIds((prev) =>
                prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id],
              )
            }
          />
        </Card>

        <Card title={locale === 'fa' ? 'انتخاب متخصص' : 'Specialist picker'}>
          <BookingStaffPicker
            staff={staff}
            selectedId={selectedStaffId}
            locale={locale}
            onSelect={setSelectedStaffId}
          />
        </Card>

        <Card title={locale === 'fa' ? 'تقویم و نوار تاریخ جلالی' : 'Jalali date strip & calendar'}>
          <div style={{ display: 'grid', gap: 14 }}>
            <BookingDateStrip
              startIso="2026-12-24"
              selectedIso={selectedDate}
              locale={locale}
              onSelect={setSelectedDate}
            />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, alignItems: 'start' }}>
              <BookingCalendar
                year={locale === 'fa' ? 1405 : 2026}
                month={locale === 'fa' ? 10 : 12}
                selectedIso={selectedDate}
                locale={locale}
                onPrevMonth={() => {}}
                onNextMonth={() => {}}
                onSelect={setSelectedDate}
              />
              <div style={{ display: 'grid', gap: 12 }}>
                <strong style={{ fontSize: 14 }}>
                  {locale === 'fa' ? 'زمان‌های آزاد' : 'Available slots'} · {formatDisplayDate(selectedDate, locale)}
                </strong>
                <BookingTimeSlotGrid
                  slots={slots}
                  selectedStartAt={selectedSlot}
                  locale={locale}
                  onSelect={setSelectedSlot}
                />
                <Button variant="primary" onClick={() => setSummaryOpen(true)}>
                  {locale === 'fa' ? 'مشاهده خلاصه رزرو' : 'Open booking summary'}
                </Button>
              </div>
            </div>
          </div>
        </Card>

        <Card title={locale === 'fa' ? 'تأیید و مدیریت نوبت' : 'Confirmation & self-service manage'}>
          <div style={{ display: 'grid', gap: 16 }}>
            <BookingConfirmationCard
              booking={{
                id: 'bk-1',
                startAt: selectedSlot,
                serviceName: services[0]!.name,
                staffName: staff[0]!.name,
                icsUrl: '#ics',
                manageToken: 'tok_demo',
              }}
              locale={locale}
              onManage={() => {}}
            />
            <BookingManageCard
              booking={{
                serviceName: services[0]!.name,
                customerName: locale === 'fa' ? 'مریم نمونه' : 'Maryam Sample',
                startAt: selectedSlot,
                status: 'confirmed',
                icsUrl: '#ics',
                canReschedule: true,
              }}
              newDate={selectedDate}
              slots={slots}
              locale={locale}
              onDateChange={setSelectedDate}
              onReschedule={setSelectedSlot}
              onCancel={() => {}}
            />
          </div>
        </Card>

        <Card title={locale === 'fa' ? 'برنامه روزانه نوبت‌ها' : 'Daily appointment agenda'}>
          <BookingAgendaTimeline
            items={agenda}
            locale={locale}
            onStatusChange={() => {}}
          />
        </Card>

        <BookingSummarySheet
          open={summaryOpen}
          onClose={() => setSummaryOpen(false)}
          services={pickedServices}
          staffName={staff.find((s) => s.id === selectedStaffId)?.name}
          startAt={selectedSlot}
          totalAmount={total}
          currency="IRT"
          locale={locale}
          holdMessage={locale === 'fa' ? 'این زمان به مدت ۵ دقیقه برای شما نگه داشته شده است' : 'Held for 5 minutes'}
        >
          <Button variant="primary" onClick={() => setSummaryOpen(false)}>
            {locale === 'fa' ? 'تأیید نهایی' : 'Confirm booking'}
          </Button>
        </BookingSummarySheet>
      </div>
    </div>
  );
}

export function StoreShowcase({ locale }: { locale: 'fa' | 'en' }) {
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [detailProduct, setDetailProduct] = useState<StoreProductItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState('v-250');
  const [carrier, setCarrier] = useState('Tipax');
  const [trackingNo, setTrackingNo] = useState('TPX-40812');

  const products: StoreProductItem[] = [
    {
      id: 'p-1',
      name: locale === 'fa' ? 'دانه قهوه اتیوپی' : 'Ethiopian Coffee Beans',
      description: locale === 'fa' ? 'رست متوسط با نت‌های گلی و مرکباتی' : 'Medium roast with floral and citrus notes',
      basePrice: 850000,
      compareAtPrice: 980000,
      effectiveStock: 3,
      variants: [
        { id: 'v-250', titleFa: '۲۵۰ گرم', titleEn: '250g', price: 850000, compareAtPrice: 980000, stockQty: 3 },
        { id: 'v-1000', titleFa: '۱ کیلوگرم', titleEn: '1kg', price: 3100000, stockQty: 12 },
      ],
      attributes: { Origin: 'Yirgacheffe' },
    },
    {
      id: 'p-2',
      name: locale === 'fa' ? 'ماگ سرامیکی دست‌ساز' : 'Handmade Ceramic Mug',
      description: locale === 'fa' ? 'ظرفیت ۲۲۰ میلی‌لیتر' : '220 ml capacity',
      basePrice: 420000,
      effectiveStock: 0,
      soldOut: true,
    },
  ];

  return (
    <div className="sf" style={{ minBlockSize: 'auto', padding: 0, background: 'transparent' }}>
      <div className="st" style={{ display: 'grid', gap: 18, maxInlineSize: 1080, marginInline: 'auto' }}>
        <Card title={locale === 'fa' ? 'کاتالوگ فروشگاه' : 'Store catalog'}>
          <div style={{ display: 'grid', gap: 14 }}>
            <StoreFilterBar
              search={search}
              onSearchChange={setSearch}
              categories={[
                { id: 'beans', name: locale === 'fa' ? 'قهوه' : 'Coffee' },
                { id: 'gear', name: locale === 'fa' ? 'تجهیزات' : 'Gear' },
              ]}
              selectedCategoryId={categoryId}
              onSelectCategory={setCategoryId}
              inStockOnly={inStockOnly}
              onToggleInStock={setInStockOnly}
              locale={locale}
            />
            <div className="st-product-grid">
              {products.map((prod) => {
                const activeVar = prod.variants?.[0] ?? null;
                const displayPrice = activeVar ? activeVar.price : prod.basePrice;
                const compareAt = activeVar?.compareAtPrice ?? prod.compareAtPrice ?? null;
                const stock = deriveStockBadge(
                  {
                    stockQty: activeVar ? activeVar.stockQty : prod.effectiveStock,
                    soldOut: prod.soldOut,
                    allowBackorder: prod.allowBackorder,
                  },
                  locale,
                );
                const soldOut = stock.state === 'sold_out';
                return (
                  <CatalogItemCard
                    key={prod.id}
                    name={prod.name}
                    description={prod.description}
                    imageUrl={prod.imageUrl}
                    meta={
                      prod.variants && prod.variants.length > 0
                        ? locale === 'fa'
                          ? `${formatDigits(prod.variants.length, 'fa')} تنوع`
                          : `${prod.variants.length} variants`
                        : undefined
                    }
                    priceLabel={formatMoney(displayPrice, { currency: 'IRT', locale })}
                    compareAtLabel={compareAt && compareAt > displayPrice ? formatMoney(compareAt, { currency: 'IRT', locale }) : undefined}
                    badge={!soldOut ? stock.label : undefined}
                    badgeTone={stock.tone}
                    fallbackKind="store"
                    soldOut={soldOut}
                    soldOutLabel={locale === 'fa' ? 'ناموجود' : 'Sold out'}
                    priceOnRequest={prod.priceOnRequest}
                    priceOnRequestLabel={locale === 'fa' ? 'استعلام قیمت' : 'Price on request'}
                    quoteLabel={locale === 'fa' ? 'استعلام' : 'Quote'}
                    addLabel={locale === 'fa' ? 'افزودن' : 'Add'}
                    onOpen={() => setDetailProduct(prod)}
                    onAdd={() => setDetailProduct(prod)}
                    onRequestQuote={() => setDetailProduct(prod)}
                  />
                );
              })}
            </div>
          </div>
        </Card>

        <Card title={locale === 'fa' ? 'سبد و تسویه حساب' : 'Cart & checkout'}>
          <StoreCheckoutForm
            lines={[
              { key: 'p-1', name: products[0]!.name, variantLabel: locale === 'fa' ? '۲۵۰ گرم' : '250g', unitPrice: 850000, quantity: 1 },
            ]}
            onRemoveLine={() => {}}
            onUpdateQty={() => {}}
            subtotal={850000}
            discountAmount={50000}
            shippingFee={95000}
            totalAmount={895000}
            freeOverSubtotal={1500000}
            freeShippingRemaining={650000}
            freeShippingProgressPct={56}
            couponInput=""
            onCouponInputChange={() => {}}
            onApplyCoupon={() => {}}
            customerName={locale === 'fa' ? 'سارا نمونه' : 'Sara Sample'}
            onCustomerNameChange={() => {}}
            customerPhone="09120001122"
            onCustomerPhoneChange={() => {}}
            city={locale === 'fa' ? 'تهران' : 'Tehran'}
            onCityChange={() => {}}
            street={locale === 'fa' ? 'خیابان ولیعصر' : 'Valiasr St'}
            onStreetChange={() => {}}
            postalCode="1234567890"
            onPostalCodeChange={() => {}}
            zones={[{ id: 'z1', name: locale === 'fa' ? 'ارسال تهران' : 'Tehran delivery', flatRate: 95000 }]}
            zoneId="z1"
            onZoneChange={() => {}}
            paymentMethod="card_to_card"
            onPaymentMethodChange={() => {}}
            cardInfo={{ number: '6037-9970-0000-0000', holder: locale === 'fa' ? 'فروشگاه نمونه' : 'Sample Store' }}
            receiptUrl=""
            onReceiptUrlChange={() => {}}
            locale={locale}
            onSubmit={(e) => e.preventDefault()}
          />
        </Card>

        <Card title={locale === 'fa' ? 'پیگیری سفارش' : 'Order tracking timeline'}>
          <StoreOrderTrackingTimeline
            trackingCode="TRK-8821"
            orderNumber="ORD-104"
            customerName={locale === 'fa' ? 'سارا نمونه' : 'Sara Sample'}
            createdAt="2026-12-23T14:30:00Z"
            status="shipped"
            carrier="Tipax"
            trackingNumber="TPX-40812"
            items={[{ key: 'l1', name: products[0]!.name, quantity: 1, itemTotal: 850000 }]}
            totalAmount={895000}
            locale={locale}
          />
        </Card>

        <Card title={locale === 'fa' ? 'کارت آماده‌سازی و ارسال' : 'Daily fulfillment card'}>
          <StoreFulfillmentCard
            order={{
              id: 'ord-1',
              orderNumber: 'ORD-104',
              trackingCode: 'TRK-8821',
              customerName: locale === 'fa' ? 'سارا نمونه' : 'Sara Sample',
              totalAmount: 895000,
              currency: 'IRT',
              createdAt: '2026-12-23T14:30:00Z',
              fulfillmentStatus: 'packing',
              addressText: locale === 'fa' ? 'تهران، خیابان ولیعصر' : 'Tehran, Valiasr St',
            }}
            carrier={carrier}
            trackingNumber={trackingNo}
            onCarrierChange={setCarrier}
            onTrackingChange={setTrackingNo}
            onPack={() => {}}
            onShip={() => {}}
            onDeliver={() => {}}
            onPrintLabel={() => {}}
            locale={locale}
          />
        </Card>

        <CatalogItemDrawer
          open={Boolean(detailProduct)}
          onClose={() => setDetailProduct(null)}
          name={detailProduct?.name ?? ''}
          description={detailProduct?.description}
          imageUrl={detailProduct?.imageUrl}
          priceLabel={(() => {
            if (!detailProduct) return '';
            const activeVar = detailProduct.variants?.find((v) => v.id === selectedVariantId) ?? detailProduct.variants?.[0];
            return formatMoney(activeVar ? activeVar.price : detailProduct.basePrice, { currency: 'IRT', locale });
          })()}
          compareAtLabel={(() => {
            if (!detailProduct) return undefined;
            const activeVar = detailProduct.variants?.find((v) => v.id === selectedVariantId) ?? detailProduct.variants?.[0];
            const cmp = activeVar?.compareAtPrice ?? detailProduct.compareAtPrice ?? null;
            const base = activeVar ? activeVar.price : detailProduct.basePrice;
            return cmp && cmp > base ? formatMoney(cmp, { currency: 'IRT', locale }) : undefined;
          })()}
          attributes={detailProduct?.attributes}
          skuVariantHeading={locale === 'fa' ? 'انتخاب تنوع' : 'Choose variant'}
          skuVariants={(detailProduct?.variants ?? []).map((v) => ({
            id: v.id,
            label: locale === 'fa' ? v.titleFa : v.titleEn || v.titleFa,
            priceLabel: formatMoney(v.price, { currency: 'IRT', locale }),
            disabled: v.stockQty <= 0 && !detailProduct?.allowBackorder,
          }))}
          selectedSkuVariantId={selectedVariantId}
          onSelectSkuVariant={setSelectedVariantId}
          quantity={1}
          quantityLabel={formatDigits(1, locale)}
          onQuantityChange={() => {}}
          addLabel={locale === 'fa' ? 'افزودن به سبد' : 'Add to cart'}
          priceOnRequest={detailProduct?.priceOnRequest}
          quoteLabel={locale === 'fa' ? 'درخواست استعلام قیمت' : 'Request quote'}
          disabled={detailProduct?.soldOut}
          onAddToCart={() => setDetailProduct(null)}
          onRequestQuote={() => setDetailProduct(null)}
        />
      </div>
    </div>
  );
}
