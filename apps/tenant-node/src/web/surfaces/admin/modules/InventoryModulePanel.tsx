import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, formatNumber, useLocale, useUiTranslator } from '@chth/ui';
import { apiJson } from '../../../offline.ts';

export default function InventoryModulePanel() {
  const { locale } = useLocale();
  const tr = useUiTranslator();
  const [stock, setStock] = useState<Record<string, any>[]>([]);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('10');

  const load = () => {
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/inventory/stock')
      .then((r) => setStock(r.data ?? []))
      .catch(() => {});
  };
  useEffect(() => { load(); }, []);

  return (
    <Card title={tr('Raw Stock & BOM Materials')} subtitle={tr('Deducted automatically on order commit via recipes')}>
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
        <Field label={tr('Material name')}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('e.g. Coffee beans')} required />
        </Field>
        <Field label={tr('Initial quantity')}>
          <Input type="number" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
        <Button variant="primary" type="submit">{tr('Add material')}</Button>
      </form>
      <div style={{ display: 'grid', gap: 6 }}>
        {stock.map((s) => (
          <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
            <span>{s.name} ({tr(s.category) || s.category})</span>
            <Badge tone={s.quantity <= s.min_threshold ? 'danger' : 'success'}>
              {formatNumber(Number(s.quantity || 0), locale)} {s.unit}
            </Badge>
          </div>
        ))}
        {stock.length === 0 && <p style={{ opacity: 0.75, margin: 0 }}>{tr('No stock items yet.')}</p>}
      </div>
    </Card>
  );
}
