import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Field,
  Input,
  Notice,
  Select,
  formatDisplayDate,
  formatMoney,
  formatNumber,
  formatTime24h,
  useLocale,
  useUiTranslator,
} from '@chth/ui';
import type { StaffMember } from '@chth/types';
import { apiJson } from '../../../offline.ts';

interface ShiftRow {
  id: string;
  staff_id: string;
  clock_in: string;
  clock_out: string | null;
  total_hours: number | null;
  total_pay: number | null;
  notes: string;
}

export function DeskShiftsSection({
  staff,
  currency,
}: {
  staff: StaffMember[];
  currency?: string;
}) {
  const { locale } = useLocale();
  const tr = useUiTranslator();
  const displayLang: 'fa' | 'en' = locale === 'fa' ? 'fa' : 'en';
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadShifts = async () => {
    try {
      const res = await apiJson<{ data: ShiftRow[] }>('/api/staff/shifts');
      setShifts(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  useEffect(() => {
    void loadShifts();
  }, []);

  useEffect(() => {
    if (!selectedStaffId && staff[0]?.id) setSelectedStaffId(staff[0].id);
  }, [staff, selectedStaffId]);

  const clockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson('/api/staff/clock-in', {
        method: 'POST',
        body: JSON.stringify({ staff_id: selectedStaffId, notes: notes.trim() }),
      });
      setNotes('');
      await loadShifts();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    } finally {
      setBusy(false);
    }
  };

  const clockOut = async (shiftId: string) => {
    setError(null);
    try {
      await apiJson('/api/staff/clock-out', {
        method: 'POST',
        body: JSON.stringify({ shift_id: shiftId }),
      });
      await loadShifts();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  const staffNameById = new Map(staff.map((s) => [s.id, s.name]));
  const activeShifts = shifts.filter((s) => !s.clock_out);
  const completedShifts = shifts.filter((s) => Boolean(s.clock_out));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card title={tr('Staff Shifts')}>
        {error && <div style={{ marginBottom: 10 }}><Notice tone="danger">{error}</Notice></div>}
        <form onSubmit={(e) => void clockIn(e)} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end', marginBottom: 14 }}>
          <Field label={tr('Staff member')}>
            <Select value={selectedStaffId} onChange={(e) => setSelectedStaffId(e.target.value)} required>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
              ))}
            </Select>
          </Field>
          <div style={{ flex: '1 1 180px', minWidth: 0 }}>
            <Field label={tr('Notes')}>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" variant="primary" disabled={!selectedStaffId || busy} loading={busy}>
            {tr('Clock in')}
          </Button>
        </form>

        <div style={{ fontWeight: 600, marginBottom: 8 }}>{tr('Active shifts')}</div>
        <div style={{ display: 'grid', gap: 8 }}>
          {activeShifts.map((sh) => (
            <div key={sh.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--chth-line)', flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong>{staffNameById.get(sh.staff_id) || sh.staff_id}</strong>
                  <Badge tone="positive">{tr('Active')}</Badge>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ws-muted)' }}>
                  {formatDisplayDate(sh.clock_in, displayLang)} · {formatTime24h(sh.clock_in, displayLang)}
                  {sh.notes ? ` · ${sh.notes}` : ''}
                </div>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void clockOut(sh.id)}>
                {tr('Clock out')}
              </Button>
            </div>
          ))}
          {activeShifts.length === 0 && <p style={{ opacity: 0.75, margin: 0 }}>{tr('No active shifts.')}</p>}
        </div>
      </Card>

      <Card title={tr('Recent shifts')}>
        <div style={{ overflowX: 'auto' }}>
          <DataTable
            rowKey={(r) => r.id}
            rows={completedShifts}
            empty={<p style={{ opacity: 0.75, margin: 0 }}>{tr('No shifts recorded yet.')}</p>}
            columns={[
              { key: 'staff', header: tr('Staff member'), render: (r) => staffNameById.get(r.staff_id) || r.staff_id },
              {
                key: 'date',
                header: tr('Date'),
                render: (r) => `${formatDisplayDate(r.clock_in, displayLang)} · ${formatTime24h(r.clock_in, displayLang)}–${r.clock_out ? formatTime24h(r.clock_out, displayLang) : ''}`,
              },
              { key: 'hours', header: tr('Hours'), align: 'right', render: (r) => <span className="tabular">{formatNumber(Number(r.total_hours || 0), locale)}</span> },
              { key: 'pay', header: tr('Amount'), align: 'right', render: (r) => <span className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatMoney(Number(r.total_pay || 0), { currency, locale })}</span> },
            ]}
          />
        </div>
      </Card>
    </div>
  );
}
