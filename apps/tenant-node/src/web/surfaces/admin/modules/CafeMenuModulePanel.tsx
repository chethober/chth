import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input } from '@chth/ui';
import { apiJson } from '../../../offline.ts';

export default function CafeMenuModulePanel() {
  const [tables, setTables] = useState<Record<string, any>[]>([]);
  const [tickets, setTickets] = useState<Record<string, any>[]>([]);
  const [label, setLabel] = useState('');
  const [zone, setZone] = useState('Main');

  const load = () => {
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/cafe-menu/tables').then((r) => setTables(r.data ?? [])).catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/cafe-menu/kds').then((r) => setTickets(r.data ?? [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const addTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    await apiJson('/api/modules/cafe-menu/tables', {
      method: 'POST',
      body: JSON.stringify({ label, zone }),
    });
    setLabel('');
    load();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card title="Dining Tables & Table QR Slugs" subtitle="Route customers from chth.me/l/...?table=<slug>">
        <form onSubmit={(e) => void addTable(e)} style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <Field label="Table Label"><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Table 4" /></Field>
          <Field label="Zone"><Input value={zone} onChange={(e) => setZone(e.target.value)} /></Field>
          <div style={{ alignSelf: 'end' }}><Button type="submit">Add Table</Button></div>
        </form>
        <div style={{ display: 'grid', gap: 6 }}>
          {tables.map((t) => (
            <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <span>{t.label} ({t.zone})</span>
              <Badge tone="accent">?table={t.qr_code_slug}</Badge>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Active KDS Kitchen Tickets">
        {tickets.map((k) => (
          <div key={k.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
            {k.station} · <Badge>{k.status}</Badge> · {k.items_json}
          </div>
        ))}
        {tickets.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>Queue is clear.</p>}
      </Card>
    </div>
  );
}
