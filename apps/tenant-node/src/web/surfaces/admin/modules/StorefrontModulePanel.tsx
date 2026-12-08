import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input } from '@chth/ui';
import { apiJson } from '../../../offline.ts';

export default function StorefrontModulePanel() {
  const [zones, setZones] = useState<Record<string, any>[]>([]);
  const [shipments, setShipments] = useState<Record<string, any>[]>([]);
  const [zoneName, setZoneName] = useState('');
  const [rate, setRate] = useState('10');

  const load = () => {
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/storefront/shipping-zones').then((r) => setZones(r.data ?? [])).catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/storefront/shipments').then((r) => setShipments(r.data ?? [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card title="Shipping Zones & Rates">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void apiJson('/api/modules/storefront/shipping-zones', {
              method: 'POST',
              body: JSON.stringify({ name: zoneName, flat_rate: Number(rate || 0) }),
            }).then(() => { setZoneName(''); load(); });
          }}
          style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'end', flexWrap: 'wrap' }}
        >
          <Field label="Zone Name"><Input value={zoneName} onChange={(e) => setZoneName(e.target.value)} placeholder="Domestic Express" /></Field>
          <Field label="Flat Rate"><Input type="number" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
          <Button type="submit">Add Zone</Button>
        </form>
        {zones.map((z) => (
          <div key={z.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
            <span>{z.name}</span>
            <Badge>{Number(z.flat_rate).toFixed(2)}</Badge>
          </div>
        ))}
      </Card>

      <Card title="Shipments & Tracking">
        {shipments.map((s) => (
          <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
            <span>Order {s.order_id} ({s.carrier})</span>
            <Badge tone="accent">{s.status}</Badge>
          </div>
        ))}
        {shipments.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No shipments created yet.</p>}
      </Card>
    </div>
  );
}
