import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input } from '@chth/ui';
import { apiJson } from '../../../offline.ts';

export default function InventoryModulePanel() {
  const [stock, setStock] = useState<Record<string, any>[]>([]);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('10');

  const load = () => {
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/inventory/stock').then((r) => setStock(r.data ?? [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  return (
    <Card title="Raw Stock & BOM Materials" subtitle="Deducted automatically on order commit via recipes">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void apiJson('/api/modules/inventory/stock', {
            method: 'POST',
            body: JSON.stringify({ name, quantity: Number(qty || 0), unit: 'kg' }),
          }).then(() => { setName(''); load(); });
        }}
        style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'end', flexWrap: 'wrap' }}
      >
        <Field label="Material Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Uji Matcha Powder" /></Field>
        <Field label="Initial Quantity"><Input type="number" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Button variant="primary" type="submit">Add Material</Button>
      </form>
      <div style={{ display: 'grid', gap: 6 }}>
        {stock.map((s) => (
          <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
            <span>{s.name} ({s.category})</span>
            <Badge tone={s.quantity <= s.min_threshold ? 'danger' : 'success'}>{s.quantity} {s.unit}</Badge>
          </div>
        ))}
      </div>
    </Card>
  );
}
