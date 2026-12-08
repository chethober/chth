import React, { useEffect, useState } from 'react';
import { Badge, Card } from '@chth/ui';
import { apiJson } from '../../../offline.ts';

export default function BookingModulePanel() {
  const [bookings, setBookings] = useState<Record<string, any>[]>([]);
  const [schedules, setSchedules] = useState<Record<string, any>[]>([]);

  useEffect(() => {
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/booking/appointments').then((r) => setBookings(r.data ?? [])).catch(() => {});
    void apiJson<{ data: Record<string, any>[] }>('/api/modules/booking/schedules').then((r) => setSchedules(r.data ?? [])).catch(() => {});
  }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card title="Time-Slot Appointments" subtitle="Conflict-protected reservations & deposits">
        {bookings.map((b) => (
          <div key={b.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
            <span>{b.customer_name} · {new Date(b.start_at).toLocaleString()}</span>
            <Badge tone={b.status === 'confirmed' ? 'success' : 'warning'}>{b.status}</Badge>
          </div>
        ))}
        {bookings.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No appointments booked yet.</p>}
      </Card>
      <Card title="Staff Availability Schedules">
        <p style={{ opacity: 0.75, margin: 0 }}>{schedules.length} configured weekly schedule block(s).</p>
      </Card>
    </div>
  );
}
