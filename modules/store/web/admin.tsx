import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, KitEmptyState, KitSegmented, Notice, Select, useLocale } from '@chth/ui';
import { BarChart3, Download, FileSpreadsheet, Layers, MessageSquare, PackageCheck, Settings, Truck } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { formatDigits, formatJalaliDateTime, formatToman } from '../src/persian.ts';
import { storeRepo } from './repo.ts';

type SubTab = 'orders' | 'catalog' | 'shipping' | 'csv' | 'rfq' | 'reports' | 'settings';

export default function StoreAdminPanel({ currency = 'تومان' }: { currency?: string }) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;

  const [subTab, setSubTab] = useState<SubTab>('orders');
  const [orders, setOrders] = useState<Record<string, any>[]>([]);
  const [products, setProducts] = useState<Record<string, any>[]>([]);
  const [zones, setZones] = useState<Record<string, any>[]>([]);
  const [rfqs, setRfqs] = useState<Record<string, any>[]>([]);
  const [reports, setReports] = useState<{ by_day: Record<string, any>[]; top_products: Record<string, any>[] } | null>(null);
  const [settings, setSettings] = useState<Record<string, any>>({
    card_to_card_number: '',
    card_to_card_holder: '',
    cod_enabled: true,
    card_to_card_enabled: true,
    gateway_enabled: true,
    whatsapp_number: '',
    telegram_username: '',
    telegram_bot_enabled: false,
  });

  const [variantDraft, setVariantDraft] = useState({ catalog_item_id: '', title_fa: '', title_en: '', sku: '', price: '', stock_qty: '5' });
  const [zoneDraft, setZoneDraft] = useState({ name: '', flat_rate: '45000', free_over_subtotal: '1500000' });
  const [csvText, setCsvText] = useState('');
  const [refundDraft, setRefundDraft] = useState<{ orderId: string; amount: string }>({ orderId: '', amount: '' });
  const [quotePriceById, setQuotePriceById] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = async () => {
    await Promise.all([
      storeRepo.listOrders().then((r) => setOrders(r.data ?? [])).catch(() => {}),
      storeRepo.listProducts().then((r) => {
        const list = r.data ?? [];
        setProducts(list);
        if (list[0]?.id) setVariantDraft((v) => (v.catalog_item_id ? v : { ...v, catalog_item_id: list[0]!.id }));
      }).catch(() => {}),
      storeRepo.listZones().then((r) => setZones(r.data ?? [])).catch(() => {}),
      storeRepo.listRfqs().then((r) => setRfqs(r.data ?? [])).catch(() => {}),
      storeRepo.getReports().then((r) => setReports(r)).catch(() => {}),
      storeRepo.getSettings().then((r) => { if (r.data) setSettings(r.data); }).catch(() => {}),
    ]);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <KitSegmented
        locale={locale}
        name="store_admin_tab"
        label={t.title}
        value={subTab}
        options={[
          { value: 'orders', label: t['store.orders_board'] },
          { value: 'catalog', label: t['nav.catalog'] },
          { value: 'shipping', label: t['nav.shipping'] },
          { value: 'csv', label: t['store.csv_tools'] },
          { value: 'rfq', label: t['store.rfq_inbox'] },
          { value: 'reports', label: t['store.reports'] },
          { value: 'settings', label: t['store.settings'] },
        ]}
        onChange={(v) => setSubTab(v as SubTab)}
      />

      {msg && <Notice tone="success">{msg}</Notice>}
      {err && <Notice tone="danger">{err}</Notice>}

      {subTab === 'orders' && (
        <Card title={t['store.orders_board']} action={<PackageCheck width={18} height={18} />}>
          <div style={{ display: 'grid', gap: 10 }}>
            {orders.map((ord) => (
              <div key={ord.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{ord.order_number}</strong> · {ord.customer_name} · <code>{ord.tracking_code}</code>
                    <div style={{ fontSize: 12, opacity: 0.75 }}>
                      {formatToman(ord.total_amount, lang, ord.currency || currency)} · {ord.store_payment_method || ord.payment_method} · {formatJalaliDateTime(ord.created_at, lang)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <Badge tone={ord.payment_status === 'paid' ? 'success' : 'accent'}>{ord.payment_status}</Badge>
                    <Badge>{ord.fulfillment_status || ord.status}</Badge>
                  </div>
                </div>

                {ord.receipt_url && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
                    <span>{lang === 'fa' ? 'فیش واریزی:' : 'Receipt:'} <code>{ord.receipt_url}</code> ({ord.receipt_status})</span>
                    {ord.receipt_status !== 'approved' && (
                      <Button size="sm" variant="secondary" onClick={() => void storeRepo.reviewReceipt(ord.id, 'approved').then(() => { setMsg(lang === 'fa' ? 'فیش تایید شد.' : 'Receipt approved.'); void loadAll(); })}>
                        {lang === 'fa' ? 'تایید فیش' : 'Approve receipt'}
                      </Button>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {(['packing', 'shipped', 'delivered', 'cancelled'] as const).map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant={st === 'cancelled' ? 'danger' : 'ghost'}
                      onClick={() => void storeRepo.updateOrderStatus(ord.id, { fulfillment_status: st }).then(() => { setMsg(`${ord.order_number} → ${st}`); void loadAll(); })}
                    >
                      {st}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setRefundDraft({ orderId: ord.id, amount: String(Math.round(Number(ord.total_amount || 0) / 2)) })}
                  >
                    {lang === 'fa' ? 'استرداد جزئی' : 'Partial refund'}
                  </Button>
                </div>

                {refundDraft.orderId === ord.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void storeRepo
                        .refundOrder(ord.id, Number(refundDraft.amount), 'Admin partial refund')
                        .then(() => {
                          setMsg(lang === 'fa' ? 'سند استرداد در دفتر کل ثبت شد.' : 'Partial refund posted to ledger.');
                          setRefundDraft({ orderId: '', amount: '' });
                          void loadAll();
                        })
                        .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Refund failed'));
                    }}
                    style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                  >
                    <Input dir="ltr" value={refundDraft.amount} onChange={(e) => setRefundDraft((p) => ({ ...p, amount: e.target.value }))} style={{ maxWidth: 140 }} />
                    <Button variant="primary" type="submit" size="sm">{lang === 'fa' ? 'ثبت استرداد' : 'Post refund'}</Button>
                  </form>
                )}
              </div>
            ))}
            {orders.length === 0 && (
              <KitEmptyState locale={locale} compact title={t['store.orders_board']} text={lang === 'fa' ? 'هنوز سفارشی ثبت نشده است.' : 'No orders yet.'} />
            )}
          </div>
        </Card>
      )}

      {subTab === 'catalog' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={lang === 'fa' ? 'افزودن تنوع کالا (سایز / رنگ)' : 'Add Product Variant'} action={<Layers width={18} height={18} />}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void storeRepo
                  .createVariant({
                    ...variantDraft,
                    price: Number(variantDraft.price || 0),
                    stock_qty: Number(variantDraft.stock_qty || 0),
                  })
                  .then(() => {
                    setMsg(lang === 'fa' ? 'تنوع جدید اضافه شد.' : 'Variant created.');
                    setVariantDraft((v) => ({ ...v, title_fa: '', title_en: '', sku: '', price: '' }));
                    void loadAll();
                  });
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}
            >
              <Select value={variantDraft.catalog_item_id} onChange={(e) => setVariantDraft({ ...variantDraft, catalog_item_id: e.target.value })} style={{ maxWidth: 200 }}>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
              <Input placeholder={lang === 'fa' ? 'عنوان تنوع (مثلاً مشکی L)' : 'Variant title'} value={variantDraft.title_fa} onChange={(e) => setVariantDraft({ ...variantDraft, title_fa: e.target.value })} required style={{ maxWidth: 160 }} />
              <Input dir="ltr" placeholder="SKU" value={variantDraft.sku} onChange={(e) => setVariantDraft({ ...variantDraft, sku: e.target.value })} style={{ maxWidth: 110 }} />
              <Input dir="ltr" placeholder={lang === 'fa' ? 'قیمت' : 'Price'} value={variantDraft.price} onChange={(e) => setVariantDraft({ ...variantDraft, price: e.target.value })} required style={{ maxWidth: 110 }} />
              <Input dir="ltr" placeholder={lang === 'fa' ? 'موجودی' : 'Stock'} value={variantDraft.stock_qty} onChange={(e) => setVariantDraft({ ...variantDraft, stock_qty: e.target.value })} style={{ maxWidth: 85 }} />
              <Button variant="primary" type="submit" size="sm">+ {lang === 'fa' ? 'ثبت تنوع' : 'Add Variant'}</Button>
            </form>
          </Card>

          <Card title={t['nav.catalog']}>
            <div style={{ display: 'grid', gap: 10 }}>
              {products.map((p) => (
                <div key={p.id} style={{ padding: 10, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <strong>{p.name}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <Button
                        size="sm"
                        variant={p.price_on_request ? 'primary' : 'secondary'}
                        onClick={() => void storeRepo.saveProductMeta(p.id, { price_on_request: !p.price_on_request, allow_backorder: p.allow_backorder }).then(() => loadAll())}
                      >
                        {t['store.price_on_request']}
                      </Button>
                      <Button
                        size="sm"
                        variant={p.allow_backorder ? 'primary' : 'secondary'}
                        onClick={() => void storeRepo.saveProductMeta(p.id, { price_on_request: p.price_on_request, allow_backorder: !p.allow_backorder }).then(() => loadAll())}
                      >
                        {t['store.backorder']}
                      </Button>
                    </div>
                  </div>
                  {(p.variants ?? []).map((v: Record<string, any>) => (
                    <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, paddingInlineStart: 12, opacity: 0.85 }}>
                      <span>{v.title_fa} {v.sku ? `(${v.sku})` : ''}</span>
                      <span>{formatToman(v.price, lang, currency)} · {lang === 'fa' ? 'موجودی' : 'Stock'}: {formatDigits(v.stock_qty, lang)}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {subTab === 'shipping' && (
        <Card title={t['store.shipping_zone']} action={<Truck width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void storeRepo
                .createZone({
                  name: zoneDraft.name,
                  flat_rate: Number(zoneDraft.flat_rate || 0),
                  free_over_subtotal: zoneDraft.free_over_subtotal ? Number(zoneDraft.free_over_subtotal) : null,
                })
                .then(() => {
                  setZoneDraft((z) => ({ ...z, name: '' }));
                  setMsg(lang === 'fa' ? 'منطقه ارسال ذخیره شد.' : 'Shipping zone added.');
                  void loadAll();
                });
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
          >
            <Input placeholder={lang === 'fa' ? 'نام منطقه (مثلاً تهران - پیک)' : 'Zone name'} value={zoneDraft.name} onChange={(e) => setZoneDraft({ ...zoneDraft, name: e.target.value })} required style={{ flex: '1 1 180px' }} />
            <Input dir="ltr" placeholder={lang === 'fa' ? 'نرخ ثابت' : 'Flat rate'} value={zoneDraft.flat_rate} onChange={(e) => setZoneDraft({ ...zoneDraft, flat_rate: e.target.value })} style={{ maxWidth: 130 }} />
            <Input dir="ltr" placeholder={lang === 'fa' ? 'آستانه رایگان' : 'Free over'} value={zoneDraft.free_over_subtotal} onChange={(e) => setZoneDraft({ ...zoneDraft, free_over_subtotal: e.target.value })} style={{ maxWidth: 140 }} />
            <Button variant="primary" type="submit" size="sm">+ {lang === 'fa' ? 'افزودن' : 'Add Zone'}</Button>
          </form>
          <div style={{ display: 'grid', gap: 6 }}>
            {zones.map((z) => (
              <div key={z.id} style={{ display: 'flex', justifyContent: 'space-between', paddingBlock: 6, borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
                <span><strong>{z.name}</strong></span>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span>{formatToman(z.flat_rate, lang, currency)} {z.free_over_subtotal ? `(${lang === 'fa' ? 'رایگان بالای' : 'free >='} ${formatToman(z.free_over_subtotal, lang, currency)})` : ''}</span>
                  <Button size="sm" variant="ghost" onClick={() => void storeRepo.deleteZone(z.id).then(() => loadAll())}>×</Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {subTab === 'csv' && (
        <Card title={t['store.csv_tools']} action={<FileSpreadsheet width={18} height={18} />}>
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void storeRepo.exportCsv().then((csv) => setCsvText(csv))}
              >
                <Download width={14} height={14} /> {lang === 'fa' ? 'دریافت خروجی CSV' : 'Load CSV Export'}
              </Button>
              <Button variant="primary"
                size="sm"
                onClick={() =>
                  void storeRepo
                    .importCsv(csvText)
                    .then((r) => {
                      setMsg(lang === 'fa' ? `${formatDigits(r.updated, lang)} ردیف به‌روزرسانی شد.` : `Updated ${r.updated} rows.`);
                      void loadAll();
                    })
                    .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Import failed'))
                }
              >
                {lang === 'fa' ? 'اعمال تغییرات CSV' : 'Import CSV Updates'}
              </Button>
            </div>
            <textarea
              dir="ltr"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={8}
              placeholder="catalog_item_id,variant_id,sku,name,title_fa,price,stock_qty,price_on_request"
              style={{
                width: '100%',
                borderRadius: 10,
                padding: 10,
                border: '1px solid var(--chth-line)',
                background: 'transparent',
                color: 'inherit',
                fontFamily: 'monospace',
                fontSize: 12,
              }}
            />
          </div>
        </Card>
      )}

      {subTab === 'rfq' && (
        <Card title={t['store.rfq_inbox']} action={<MessageSquare width={18} height={18} />}>
          <div style={{ display: 'grid', gap: 10 }}>
            {rfqs.map((rfq) => (
              <div key={rfq.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <span><strong>{rfq.tracking_code}</strong> · {rfq.customer_name} ({rfq.customer_phone})</span>
                  <Badge tone={rfq.status === 'converted' ? 'success' : 'accent'}>{rfq.status}</Badge>
                </div>
                {rfq.status !== 'converted' && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Input
                      dir="ltr"
                      placeholder={lang === 'fa' ? 'قیمت پیشنهادی' : 'Quoted price'}
                      value={quotePriceById[rfq.id] || ''}
                      onChange={(e) => setQuotePriceById((p) => ({ ...p, [rfq.id]: e.target.value }))}
                      style={{ maxWidth: 160 }}
                    />
                    <Button variant="primary"
                      size="sm"
                      onClick={() =>
                        void storeRepo
                          .convertRfq(rfq.id, Number(quotePriceById[rfq.id] || 0))
                          .then((r) => {
                            setMsg(`${lang === 'fa' ? 'تبدیل به سفارش شد:' : 'Converted to order:'} ${r.order_number}`);
                            void loadAll();
                          })
                      }
                    >
                      {lang === 'fa' ? 'تبدیل به سفارش' : 'Convert to Order'}
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {rfqs.length === 0 && (
              <KitEmptyState locale={locale} compact title={t['store.rfq_inbox']} text={lang === 'fa' ? 'درخواست قیمتی وجود ندارد.' : 'No RFQs yet.'} />
            )}
          </div>
        </Card>
      )}

      {subTab === 'reports' && (
        <Card title={t['store.reports']} action={<BarChart3 width={18} height={18} />}>
          <div style={{ display: 'grid', gap: 12 }}>
            {(reports?.top_products ?? []).map((p) => (
              <div key={p.catalog_item_id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--chth-line)', paddingBlock: 6, fontSize: 13 }}>
                <span>{p.item_name} ({formatDigits(p.units_sold, lang)})</span>
                <strong>{formatToman(p.gross_revenue, lang, currency)}</strong>
              </div>
            ))}
            {(reports?.top_products ?? []).length === 0 && (
              <KitEmptyState locale={locale} compact title={t['store.reports']} text={lang === 'fa' ? 'داده فروشی هنوز ثبت نشده.' : 'No sales recorded yet.'} />
            )}
          </div>
        </Card>
      )}

      {subTab === 'settings' && (
        <Card title={t['store.settings']} action={<Settings width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void storeRepo.saveSettings(settings).then(() => setMsg(lang === 'fa' ? 'تنظیمات ذخیره شد.' : 'Store settings saved.'));
            }}
            style={{ display: 'grid', gap: 10, maxWidth: 460 }}
          >
            <Field label={lang === 'fa' ? 'شماره کارت بانکی' : 'Card-to-card number'}>
              <Input dir="ltr" value={settings.card_to_card_number || ''} onChange={(e) => setSettings({ ...settings, card_to_card_number: e.target.value })} placeholder="6037-9918-..." />
            </Field>
            <Field label={lang === 'fa' ? 'نام صاحب حساب' : 'Card holder name'}>
              <Input value={settings.card_to_card_holder || ''} onChange={(e) => setSettings({ ...settings, card_to_card_holder: e.target.value })} />
            </Field>
            <Field label="WhatsApp">
              <Input dir="ltr" value={settings.whatsapp_number || ''} onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })} placeholder="+98912..." />
            </Field>
            <Field label="Telegram">
              <Input dir="ltr" value={settings.telegram_username || ''} onChange={(e) => setSettings({ ...settings, telegram_username: e.target.value })} placeholder="@store_admin" />
            </Field>
            <Button variant="primary" type="submit">{lang === 'fa' ? 'ذخیره تنظیمات' : 'Save Settings'}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
