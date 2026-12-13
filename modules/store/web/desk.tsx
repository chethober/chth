import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Input, KitEmptyState, Notice, useLocale } from '@chth/ui';
import { PackageCheck, Printer, Truck } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { formatJalaliDateTime, formatToman } from '../src/persian.ts';
import { storeRepo } from './repo.ts';

export default function StoreDeskPanel({ currency = 'تومان' }: { currency?: string }) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;

  const [orders, setOrders] = useState<Record<string, any>[]>([]);
  const [carrierDraft, setCarrierDraft] = useState<Record<string, string>>({});
  const [trackDraft, setTrackDraft] = useState<Record<string, string>>({});
  const [labelOrder, setLabelOrder] = useState<Record<string, any> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => {
    void storeRepo.listOrders().then((r) => setOrders(r.data ?? [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const queue = orders.filter((o) => !['cancelled', 'returned'].includes(o.fulfillment_status));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && <Notice tone="success">{msg}</Notice>}

      <Card title={t['store.pick_pack']} action={<PackageCheck width={18} height={18} />}>
        <div style={{ display: 'grid', gap: 10 }}>
          {queue.map((ord) => {
            const addr = (() => {
              try { return JSON.parse(ord.address_json || '{}'); } catch { return {}; }
            })() as Record<string, string>;
            const nextCarrier = carrierDraft[ord.id] ?? ord.carrier ?? 'Post / Tipax';
            const nextTracking = trackDraft[ord.id] ?? ord.tracking_number ?? '';

            return (
              <div
                key={ord.id}
                style={{
                  padding: 12,
                  borderRadius: 12,
                  border: '1px solid var(--chth-line)',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{ord.order_number}</strong> · {ord.customer_name}
                    <div style={{ fontSize: 12, opacity: 0.75 }}>
                      {ord.tracking_code} · {formatToman(ord.total_amount, lang, ord.currency || currency)} · {formatJalaliDateTime(ord.created_at, lang)}
                    </div>
                    {(addr.city || addr.street) && (
                      <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
                        {[addr.city, addr.street, addr.postal_code].filter(Boolean).join('، ')}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <Badge tone={ord.fulfillment_status === 'delivered' ? 'success' : 'accent'}>
                      {ord.fulfillment_status || ord.status}
                    </Badge>
                    <Button size="sm" variant="ghost" onClick={() => setLabelOrder(ord)}>
                      <Printer width={14} height={14} />
                    </Button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Input
                    value={nextCarrier}
                    onChange={(e) => setCarrierDraft((p) => ({ ...p, [ord.id]: e.target.value }))}
                    placeholder={lang === 'fa' ? 'پست / تیپاکس' : 'Carrier'}
                    style={{ maxWidth: 150 }}
                  />
                  <Input
                    dir="ltr"
                    value={nextTracking}
                    onChange={(e) => setTrackDraft((p) => ({ ...p, [ord.id]: e.target.value }))}
                    placeholder={lang === 'fa' ? 'کد رهگیری مرسوله' : 'Carrier tracking #'}
                    style={{ maxWidth: 200 }}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void storeRepo
                        .updateOrderStatus(ord.id, { fulfillment_status: 'packing', carrier: nextCarrier, tracking_number: nextTracking })
                        .then(() => {
                          setMsg(lang === 'fa' ? `سفارش ${ord.order_number} در حال بسته‌بندی.` : `Order ${ord.order_number} packing.`);
                          load();
                        })
                    }
                  >
                    {lang === 'fa' ? 'بسته‌بندی' : 'Pack'}
                  </Button>
                  <Button variant="primary"
                    size="sm"
                    onClick={() =>
                      void storeRepo
                        .updateOrderStatus(ord.id, { fulfillment_status: 'shipped', carrier: nextCarrier, tracking_number: nextTracking })
                        .then(() => {
                          setMsg(lang === 'fa' ? `سفارش ${ord.order_number} ارسال شد.` : `Order ${ord.order_number} shipped.`);
                          load();
                        })
                    }
                  >
                    <Truck width={14} height={14} /> {lang === 'fa' ? 'ثبت ارسال' : 'Ship'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void storeRepo
                        .updateOrderStatus(ord.id, { fulfillment_status: 'delivered', carrier: nextCarrier, tracking_number: nextTracking })
                        .then(() => {
                          setMsg(lang === 'fa' ? `سفارش ${ord.order_number} تحویل شد.` : `Order ${ord.order_number} delivered.`);
                          load();
                        })
                    }
                  >
                    {lang === 'fa' ? 'تحویل شد' : 'Delivered'}
                  </Button>
                </div>
              </div>
            );
          })}

          {queue.length === 0 && (
            <KitEmptyState locale={locale} compact title={t['store.pick_pack']} text={lang === 'fa' ? 'سفارشی در صف نیست.' : 'No orders queued for packing.'} />
          )}
        </div>
      </Card>

      {labelOrder && (
        <Card title={`${lang === 'fa' ? 'برچسب ارسال' : 'Shipping Label'} · ${labelOrder.order_number}`}>
          <div style={{ display: 'grid', gap: 6, fontSize: 13 }}>
            <div><strong>{labelOrder.customer_name}</strong></div>
            <div>{labelOrder.tracking_code} · {labelOrder.carrier || 'Post'} {labelOrder.tracking_number}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <Button variant="primary" size="sm" onClick={() => window.print()}>{lang === 'fa' ? 'چاپ برچسب' : 'Print Label'}</Button>
              <Button size="sm" variant="ghost" onClick={() => setLabelOrder(null)}>{lang === 'fa' ? 'بستن' : 'Close'}</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
