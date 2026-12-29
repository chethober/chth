import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ChthCodeInput,
  ChthDatePicker,
  ChthSelect,
  ConfirmDialog,
  DataTable,
  Field,
  FormDialog,
  Input,
  Notice,
  formatCents,
  formatDisplayDate,
  formatMoney,
  formatNumber,
  useLocale,
  useUiTranslator,
} from '@chth/ui';
import type { StaffMember } from '@chth/types';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiJson } from '../../../offline.ts';

interface StaffDraft {
  id?: string;
  name: string;
  email: string;
  role: string;
  role_scope: 'desk' | 'admin';
  pin: string;
  hourly_rate: string;
  base_salary: string;
  commission_type: 'none' | 'percent_revenue' | 'percent_margin' | 'fixed_per_item';
  commission_rate: string;
  status: 'active' | 'inactive';
}

const EMPTY_STAFF: StaffDraft = {
  name: '',
  email: '',
  role: 'Staff',
  role_scope: 'desk',
  pin: '',
  hourly_rate: '0',
  base_salary: '0',
  commission_type: 'none',
  commission_rate: '0',
  status: 'active',
};

export function HrAdminSection({
  currency,
  staff,
  onReload,
}: {
  currency?: string;
  staff: StaffMember[];
  onReload: () => Promise<void>;
}) {
  const { locale } = useLocale();
  const tr = useUiTranslator();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<StaffDraft>(EMPTY_STAFF);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);

  const [periodStart, setPeriodStart] = useState(() => new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [payrollRuns, setPayrollRuns] = useState<Record<string, any>[]>([]);
  const [payrollMsg, setPayrollMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const loadRuns = async () => {
    const res = await apiJson<{ runs: Record<string, any>[] }>('/api/payroll/runs').catch(() => ({ runs: [] }));
    setPayrollRuns(res.runs ?? []);
  };

  useEffect(() => {
    void loadRuns();
  }, []);

  const openCreate = () => {
    setError(null);
    setDraft(EMPTY_STAFF);
    setDialogOpen(true);
  };

  const openEdit = (s: StaffMember) => {
    setError(null);
    setDraft({
      id: s.id,
      name: s.name,
      email: s.email || '',
      role: s.role || 'Staff',
      role_scope: s.role_scope === 'admin' ? 'admin' : 'desk',
      pin: '',
      hourly_rate: String(s.hourly_rate ?? 0),
      base_salary: String(s.base_salary ?? 0),
      commission_type: s.commission_type || 'none',
      commission_rate: String(s.commission_rate ?? 0),
      status: s.status === 'inactive' ? 'inactive' : 'active',
    });
    setDialogOpen(true);
  };

  const saveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        name: draft.name.trim(),
        email: draft.email.trim(),
        role: draft.role.trim(),
        role_scope: draft.role_scope,
        hourly_rate: Number(draft.hourly_rate || 0),
        base_salary: Number(draft.base_salary || 0),
        commission_type: draft.commission_type,
        commission_rate: Number(draft.commission_rate || 0),
        status: draft.status,
      };
      if (draft.pin.trim()) payload.pin = draft.pin.trim();
      if (draft.id) {
        await apiJson(`/api/staff/${encodeURIComponent(draft.id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiJson('/api/staff', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setDialogOpen(false);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    } finally {
      setSaving(false);
    }
  };

  const runPayroll = async () => {
    setPayrollMsg(null);
    try {
      const r = await apiJson<{ total_gross_cents: number }>('/api/payroll/runs', {
        method: 'POST',
        body: JSON.stringify({ period_start: periodStart, period_end: periodEnd, post_to_ledger: true }),
      });
      setPayrollMsg({
        tone: 'success',
        text: tr('Payroll run approved: {amount}', { amount: formatCents(r.total_gross_cents, { currency, locale }) }),
      });
      await loadRuns();
    } catch (err) {
      setPayrollMsg({ tone: 'danger', text: err instanceof Error ? err.message : tr('Could not save changes.') });
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card
        title={tr('Team & Commission-Based Payroll')}
        action={
          <Button variant="primary" size="sm" icon={<Plus width={15} height={15} />} onClick={openCreate}>
            {tr('Add staff member')}
          </Button>
        }
      >
        <div style={{ display: 'grid', gap: 10 }}>
          {staff.map((s) => (
            <div key={s.id} className="ws-row-card">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong>{s.name}</strong>
                  <Badge>{s.role}</Badge>
                  <Badge tone={s.status === 'inactive' ? 'danger' : 'success'}>
                    {s.status === 'inactive' ? tr('Inactive') : tr('Active')}
                  </Badge>
                </div>
                <div style={{ fontSize: 12, color: 'var(--ws-muted)', marginTop: 2 }}>
                  {tr(`Commission: ${s.commission_type}`)} {formatNumber(Number(s.commission_rate || 0), locale)}
                  {s.hourly_rate ? ` · ${tr('Hourly rate')}: ${formatMoney(Number(s.hourly_rate), { currency, locale })}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Button variant="ghost" size="sm" icon={<KeyRound width={14} height={14} aria-hidden="true" />} onClick={() => openEdit(s)}>
                  {tr('Set PIN')}
                </Button>
                <Button variant="ghost" size="sm" icon={<Pencil width={14} height={14} aria-hidden="true" />} onClick={() => openEdit(s)}>
                  {tr('Edit')}
                </Button>
                <Button variant="danger-ghost" size="sm" icon={<Trash2 width={14} height={14} aria-hidden="true" />} onClick={() => setDeleteTarget(s)}>
                  {tr('Delete')}
                </Button>
              </div>
            </div>
          ))}
          {staff.length === 0 && <p style={{ opacity: 0.75, margin: 0 }}>{tr('No staff members added yet.')}</p>}
        </div>
      </Card>

      <Card title={tr('Payroll History')}>
        {payrollMsg && <div style={{ marginBottom: 10 }}><Notice tone={payrollMsg.tone}>{payrollMsg.text}</Notice></div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end', marginBottom: 14 }}>
          <Field label={tr('From')}>
            <ChthDatePicker value={periodStart} onChange={setPeriodStart} locale={locale === 'fa' ? 'fa' : 'en'} />
          </Field>
          <Field label={tr('To')}>
            <ChthDatePicker value={periodEnd} onChange={setPeriodEnd} locale={locale === 'fa' ? 'fa' : 'en'} />
          </Field>
          <Button variant="primary" size="sm" onClick={() => void runPayroll()}>
            {tr('Run commission payroll')}
          </Button>
        </div>

        <DataTable
          rowKey={(r) => String(r.id)}
          rows={payrollRuns}
          empty={<p style={{ opacity: 0.75, margin: 0 }}>{tr('No payroll runs yet.')}</p>}
          columns={[
            {
              key: 'period',
              header: tr('Date'),
              render: (r) => `${formatDisplayDate(String(r.period_start), locale === 'fa' ? 'fa' : 'en')} – ${formatDisplayDate(String(r.period_end), locale === 'fa' ? 'fa' : 'en')}`,
            },
            { key: 'status', header: tr('Status'), render: (r) => <Badge tone="success">{r.status === 'approved' ? tr('Approved') : r.status === 'draft' ? tr('Draft') : String(r.status)}</Badge> },
            {
              key: 'gross',
              header: tr('Amount'),
              align: 'right',
              render: (r) => <span className="tabular">{formatCents(Number(r.total_gross_cents || 0), { currency, locale })}</span>,
            },
          ]}
        />
      </Card>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={draft.id ? tr('Edit staff member') : tr('Add staff member')}
        submitLabel={tr('Save')}
        busy={saving}
        onSubmit={(e) => void saveStaff(e)}
        size="lg"
      >
        {error && <Notice tone="danger">{error}</Notice>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <Field label={tr('Name')}>
            <Input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} required />
          </Field>
          <Field label={tr('Email')}>
            <Input dir="ltr" type="email" value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} />
          </Field>
          <Field label={tr('Role title')}>
            <Input value={draft.role} onChange={(e) => setDraft((d) => ({ ...d, role: e.target.value }))} required />
          </Field>
          <Field label={tr('Access scope')}>
            <ChthSelect
              value={draft.role_scope}
              onChange={(v) => setDraft((d) => ({ ...d, role_scope: v === 'admin' ? 'admin' : 'desk' }))}
              options={[
                { value: 'desk', label: tr('Surface: daily') },
                { value: 'admin', label: tr('Surface: admin') },
              ]}
            />
          </Field>
          <Field label={tr('PIN (4-8 digits)')} hint={draft.id ? tr('Leave blank to keep current PIN') : undefined}>
            <ChthCodeInput
              value={draft.pin}
              onChange={(v) => setDraft((d) => ({ ...d, pin: v }))}
              length={4}
              maxLength={8}
              mask
              autoComplete="off"
              aria-label={tr('PIN (4-8 digits)')}
            />
          </Field>
          <Field label={tr('Status')}>
            <ChthSelect
              value={draft.status}
              onChange={(v) => setDraft((d) => ({ ...d, status: v === 'inactive' ? 'inactive' : 'active' }))}
              options={[
                { value: 'active', label: tr('Active') },
                { value: 'inactive', label: tr('Inactive') },
              ]}
            />
          </Field>
          <Field label={tr('Hourly rate')}>
            <Input type="number" min="0" step="1" value={draft.hourly_rate} onChange={(e) => setDraft((d) => ({ ...d, hourly_rate: e.target.value }))} />
          </Field>
          <Field label={tr('Base salary')}>
            <Input type="number" min="0" step="1" value={draft.base_salary} onChange={(e) => setDraft((d) => ({ ...d, base_salary: e.target.value }))} />
          </Field>
          <Field label={tr('Commission type')}>
            <ChthSelect
              value={draft.commission_type}
              onChange={(v) => setDraft((d) => ({ ...d, commission_type: v as StaffDraft['commission_type'] }))}
              options={[
                { value: 'none', label: tr('Commission: none') },
                { value: 'percent_revenue', label: tr('Commission: percent_revenue') },
                { value: 'percent_margin', label: tr('Commission: percent_margin') },
                { value: 'fixed_per_item', label: tr('Commission: fixed_per_item') },
              ]}
            />
          </Field>
          <Field label={tr('Commission rate')}>
            <Input type="number" min="0" step="0.1" value={draft.commission_rate} onChange={(e) => setDraft((d) => ({ ...d, commission_rate: e.target.value }))} />
          </Field>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={tr('Delete staff member')}
        description={tr('Are you sure you want to delete {name}?', { name: deleteTarget?.name || '' })}
        confirmLabel={tr('Delete')}
        onConfirm={() => {
          if (deleteTarget) {
            void apiJson(`/api/staff/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' }).then(() => onReload());
          }
        }}
      />
    </div>
  );
}
