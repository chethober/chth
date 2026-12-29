import React, { Suspense, lazy, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  Field,
  FormDialog,
  Input,
  Notice,
  ChthSelect,
  Textarea,
  formatCents,
  formatDisplayDate,
  formatNumber,
  useLocale,
  useUiTranslator,
} from '@chth/ui';
import type { Customer } from '@chth/types';
import { Award, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiJson } from '../../../offline.ts';

const LoyaltyModulePanel = lazy(() => import('../modules/LoyaltyModulePanel.tsx'));

interface CustomerDraft {
  id?: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
}

const EMPTY_CUST: CustomerDraft = { name: '', phone: '', email: '', notes: '' };

export function CrmAdminSection({
  currency,
  customers,
  onReload,
}: {
  currency?: string;
  customers: Customer[];
  onReload: () => Promise<void>;
}) {
  const { locale } = useLocale();
  const tr = useUiTranslator();
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<CustomerDraft>(EMPTY_CUST);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const [loyaltyTarget, setLoyaltyTarget] = useState<Customer | null>(null);
  const [balance, setBalance] = useState<{ stamps: number; points: number; wallet_cents: number; entries: Record<string, any>[] } | null>(null);
  const [adjust, setAdjust] = useState({ kind: 'earn', stamps: '0', points: '0', wallet: '0', note: '' });
  const [loyaltyMsg, setLoyaltyMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const openCreate = () => {
    setError(null);
    setDraft(EMPTY_CUST);
    setDialogOpen(true);
  };

  const openEdit = (c: Customer) => {
    setError(null);
    setDraft({ id: c.id, name: c.name, phone: c.phone, email: c.email || '', notes: c.notes || '' });
    setDialogOpen(true);
  };

  const saveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (draft.id) {
        await apiJson(`/api/customers/${encodeURIComponent(draft.id)}`, {
          method: 'PUT',
          body: JSON.stringify({ name: draft.name, phone: draft.phone, email: draft.email, notes: draft.notes }),
        });
      } else {
        await apiJson('/api/customers', {
          method: 'POST',
          body: JSON.stringify({ name: draft.name, phone: draft.phone, email: draft.email, notes: draft.notes }),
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

  const openLoyalty = async (c: Customer) => {
    setLoyaltyTarget(c);
    setLoyaltyMsg(null);
    setBalance(null);
    try {
      const res = await apiJson<{ stamps: number; points: number; wallet_cents: number; entries: Record<string, any>[] }>(
        `/api/crm/loyalty/balance/${encodeURIComponent(c.id)}`,
      );
      setBalance(res);
    } catch (err) {
      setLoyaltyMsg({ tone: 'danger', text: err instanceof Error ? err.message : tr('Could not save changes.') });
    }
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loyaltyTarget) return;
    setLoyaltyMsg(null);
    try {
      await apiJson('/api/crm/loyalty/adjust', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: loyaltyTarget.id,
          kind: adjust.kind,
          stamps: Number(adjust.stamps || 0),
          points: Number(adjust.points || 0),
          wallet_delta_cents: Math.round(Number(adjust.wallet || 0) * 100),
          note: adjust.note.trim(),
        }),
      });
      setAdjust({ kind: 'earn', stamps: '0', points: '0', wallet: '0', note: '' });
      setLoyaltyMsg({ tone: 'success', text: tr('Loyalty balance updated.') });
      const res = await apiJson<{ stamps: number; points: number; wallet_cents: number; entries: Record<string, any>[] }>(
        `/api/crm/loyalty/balance/${encodeURIComponent(loyaltyTarget.id)}`,
      );
      setBalance(res);
      await onReload();
    } catch (err) {
      setLoyaltyMsg({ tone: 'danger', text: err instanceof Error ? err.message : tr('Could not save changes.') });
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q) || (c.email || '').toLowerCase().includes(q);
  });

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card
        title={tr('Customer Directory (CRM)')}
        action={
          <Button variant="primary" size="sm" icon={<Plus width={15} height={15} />} onClick={openCreate}>
            {tr('Add customer')}
          </Button>
        }
      >
        <DataTable<Customer>
          caption={tr('Customer Directory (CRM)')}
          rows={customers}
          rowKey={(c) => c.id}
          filterable
          filterPlaceholder={tr('Search customers...')}
          filterText={(c) => `${c.name} ${c.phone} ${c.email || ''} ${c.notes || ''}`}
          stickyHeader
          empty={<p style={{ opacity: 0.75, margin: 0 }}>{tr('No customers recorded yet.')}</p>}
          columns={[
            {
              key: 'name',
              header: tr('Name'),
              sortable: true,
              sortValue: (c) => c.name,
              render: (c) => (
                <div>
                  <strong>{c.name}</strong>
                  {c.notes && <div style={{ fontSize: 12, color: 'var(--ws-muted)' }}>{c.notes}</div>}
                </div>
              ),
            },
            {
              key: 'phone',
              header: tr('Phone'),
              sortable: true,
              sortValue: (c) => c.phone,
              render: (c) => <span dir="ltr">{c.phone}</span>,
            },
            {
              key: 'wallet',
              header: tr('Wallet'),
              numeric: true,
              sortable: true,
              sortValue: (c) => Number(c.wallet_balance_cents || 0),
              render: (c) => (
                <Badge tone="success">{formatCents(c.wallet_balance_cents, { currency, locale })}</Badge>
              ),
            },
            {
              key: 'actions',
              header: tr('Actions'),
              align: 'right',
              render: (c) => (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <Button variant="secondary" size="sm" icon={<Award width={14} height={14} aria-hidden="true" />} onClick={() => void openLoyalty(c)}>
                    {tr('Loyalty & Notes')}
                  </Button>
                  <Button variant="ghost" size="sm" icon={<Pencil width={14} height={14} aria-hidden="true" />} onClick={() => openEdit(c)}>
                    {tr('Edit')}
                  </Button>
                  <Button variant="danger-ghost" size="sm" icon={<Trash2 width={14} height={14} aria-hidden="true" />} onClick={() => setDeleteTarget(c)}>
                    {tr('Delete')}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </Card>

      <Suspense fallback={<Notice>{tr('Loading loyalty…')}</Notice>}>
        <LoyaltyModulePanel />
      </Suspense>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={draft.id ? tr('Edit customer') : tr('Add customer')}
        submitLabel={tr('Save')}
        busy={saving}
        onSubmit={(e) => void saveCustomer(e)}
      >
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label={tr('Name')}>
          <Input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} required />
        </Field>
        <Field label={tr('Phone')}>
          <Input dir="ltr" value={draft.phone} onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))} required />
        </Field>
        <Field label={tr('Email')}>
          <Input dir="ltr" type="email" value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} />
        </Field>
        <Field label={tr('Notes')}>
          <Textarea rows={3} value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
        </Field>
      </FormDialog>

      <Dialog
        open={Boolean(loyaltyTarget)}
        onClose={() => setLoyaltyTarget(null)}
        title={`${loyaltyTarget?.name || ''} · ${tr('Loyalty & Notes')}`}
        size="lg"
      >
        <div style={{ display: 'grid', gap: 14 }}>
          {loyaltyMsg && <Notice tone={loyaltyMsg.tone}>{loyaltyMsg.text}</Notice>}
          {balance && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Badge tone="accent">{tr('Stamps')}: {formatNumber(balance.stamps, locale)}</Badge>
              <Badge tone="accent">{tr('Points')}: {formatNumber(balance.points, locale)}</Badge>
              <Badge tone="success">{tr('Wallet')}: {formatCents(balance.wallet_cents, { currency, locale })}</Badge>
            </div>
          )}

          <form onSubmit={(e) => void submitAdjust(e)} style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
              <Field label={tr('Adjustment kind')}>
                <ChthSelect
                  value={adjust.kind}
                  onChange={(v) => setAdjust((a) => ({ ...a, kind: v }))}
                  options={[
                    { value: 'earn', label: tr('Kind: earn') },
                    { value: 'redeem', label: tr('Kind: redeem') },
                    { value: 'adjust', label: tr('Kind: adjust') },
                    { value: 'cashback', label: tr('Kind: cashback') },
                  ]}
                />
              </Field>
              <Field label={tr('Stamps')}>
                <Input type="number" step="1" value={adjust.stamps} onChange={(e) => setAdjust((a) => ({ ...a, stamps: e.target.value }))} />
              </Field>
              <Field label={tr('Points')}>
                <Input type="number" step="1" value={adjust.points} onChange={(e) => setAdjust((a) => ({ ...a, points: e.target.value }))} />
              </Field>
              <Field label={tr('Wallet')}>
                <Input type="number" step="1" value={adjust.wallet} onChange={(e) => setAdjust((a) => ({ ...a, wallet: e.target.value }))} />
              </Field>
            </div>
            <Field label={tr('Adjustment note')}>
              <Input value={adjust.note} onChange={(e) => setAdjust((a) => ({ ...a, note: e.target.value }))} />
            </Field>
            <Button type="submit" variant="primary">{tr('Adjust balance')}</Button>
          </form>

          <div>
            <h4 style={{ margin: '0 0 8px' }}>{tr('History')}</h4>
            {balance && balance.entries.length > 0 ? (
              <div style={{ display: 'grid', gap: 6 }}>
                {balance.entries.slice(0, 15).map((entry) => (
                  <div key={String(entry.id)} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
                    <span>
                      <Badge>{tr(`Kind: ${entry.kind}`)}</Badge>
                      {entry.note ? ` · ${String(entry.note)}` : ''}
                    </span>
                    <span className="tabular">
                      {Number(entry.stamps) ? `${tr('Stamps')} ${formatNumber(Number(entry.stamps), locale)} ` : ''}
                      {Number(entry.points) ? `${tr('Points')} ${formatNumber(Number(entry.points), locale)} ` : ''}
                      {Number(entry.wallet_delta_cents) ? formatCents(Number(entry.wallet_delta_cents), { currency, locale }) : ''}
                      {' · '}{formatDisplayDate(String(entry.created_at), locale === 'fa' ? 'fa' : 'en')}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ opacity: 0.75, margin: 0 }}>{tr('No loyalty transactions yet.')}</p>
            )}
          </div>
        </div>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={tr('Delete customer')}
        description={tr('Are you sure you want to delete {name}?', { name: deleteTarget?.name || '' })}
        confirmLabel={tr('Delete')}
        onConfirm={() => {
          if (deleteTarget) {
            void apiJson(`/api/customers/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' }).then(() => onReload());
          }
        }}
      />
    </div>
  );
}
