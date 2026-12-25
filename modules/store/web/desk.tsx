import React, { useEffect, useState } from 'react';
import { Button, Card, KitEmptyState, Notice, useLocale } from '@chth/ui';
import { StoreFulfillmentCard } from '@chth/ui/store';
import { PackageCheck } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { storeRepo } from './repo.ts';

export default function StoreDeskPanel({ currency = 'IRT' }: { currency?: string }) {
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

      <Card title={t['store.pick_pack']} action={<PackageCheck width={18} height={18} aria-hidden="true" />}>
        <div style={{ display: 'grid', gap: 10 }}>
          {queue.map((ord) => {
            const addr = (() => {
              try { return JSON.parse(ord.address_json || '{}'); } catch { return {}; }
            })() as Record<string, string>;
            const nextCarrier = carrierDraft[ord.id] ?? ord.carrier ?? 'Post / Tipax';
            const nextTracking = trackDraft[ord.id] ?? ord.tracking_number ?? '';
            const addressText = [addr.city, addr.street, addr.postal_code].filter(Boolean).join('، ');

            return (
              <StoreFulfillmentCard
                key={ord.id}
                order={{
                  id: String(ord.id),
                  orderNumber: String(ord.order_number || ''),
                  trackingCode: String(ord.tracking_code || ''),
                  customerName: String(ord.customer_name || ''),
                  totalAmount: Number(ord.total_amount || 0),
                  currency: ord.currency || currency || 'IRT',
                  createdAt: String(ord.created_at || ''),
                  fulfillmentStatus: String(ord.fulfillment_status || ord.status || 'open'),
                  addressText: addressText || undefined,
                }}
                carrier={nextCarrier}
                trackingNumber={nextTracking}
                onCarrierChange={(v) => setCarrierDraft((p) => ({ ...p, [ord.id]: v }))}
                onTrackingChange={(v) => setTrackDraft((p) => ({ ...p, [ord.id]: v }))}
                onPack={() =>
                  void storeRepo
                    .updateOrderStatus(ord.id, { fulfillment_status: 'packing', carrier: nextCarrier, tracking_number: nextTracking })
                    .then(() => {
                      setMsg(lang === 'fa' ? `سفارش ${ord.order_number} در حال بسته‌بندی.` : `Order ${ord.order_number} packing.`);
                      load();
                    })
                }
                onShip={() =>
                  void storeRepo
                    .updateOrderStatus(ord.id, { fulfillment_status: 'shipped', carrier: nextCarrier, tracking_number: nextTracking })
                    .then(() => {
                      setMsg(lang === 'fa' ? `سفارش ${ord.order_number} ارسال شد.` : `Order ${ord.order_number} shipped.`);
                      load();
                    })
                }
                onDeliver={() =>
                  void storeRepo
                    .updateOrderStatus(ord.id, { fulfillment_status: 'delivered', carrier: nextCarrier, tracking_number: nextTracking })
                    .then(() => {
                      setMsg(lang === 'fa' ? `سفارش ${ord.order_number} تحویل شد.` : `Order ${ord.order_number} delivered.`);
                      load();
                    })
                }
                onPrintLabel={() => setLabelOrder(ord)}
                locale={lang}
              />
            );
          })}

          {queue.length === 0 && (
            <KitEmptyState locale={locale} compact title={t['store.pick_pack']} text={lang === 'fa' ? 'سفارشی در صف نیست.' : 'No orders queued for packing.'} />
          )}
        </div>
      </Card>

      {labelOrder && (
        <Card title={`${lang === 'fa' ? 'برچسب ارسال' : 'Shipping Label'} · ${labelOrder.order_number}`}>
          <div className="ws-panel" style={{ display: 'grid', gap: 6, fontSize: 13 }}>
            <div><strong>{labelOrder.customer_name}</strong></div>
            <div><span dir="ltr">{labelOrder.tracking_code}</span> · {labelOrder.carrier || 'Post'} <span dir="ltr">{labelOrder.tracking_number}</span></div>
            <div style={{ display: 'flex', gap: 8, marginBlockStart: 8 }}>
              <Button variant="primary" size="sm" className="ws-touch-btn" onClick={() => window.print()}>{lang === 'fa' ? 'چاپ برچسب' : 'Print Label'}</Button>
              <Button size="sm" variant="ghost" className="ws-touch-btn" onClick={() => setLabelOrder(null)}>{lang === 'fa' ? 'بستن' : 'Close'}</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
