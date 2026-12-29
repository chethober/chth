import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ChthCombobox,
  ChthDatePicker,
  ChthSelect,
  DataTable,
  Field,
  Input,
  Notice,
  Stat,
  StatGrid,
  formatCents,
  formatDisplayDate,
  formatMoney,
  formatNumber,
  useLocale,
  useUiTranslator,
} from '@chth/ui';
import { Plus, Trash2 } from 'lucide-react';
import { apiJson } from '../../../offline.ts';

interface LedgerAccount {
  code: string;
  name: string;
  account_type: string;
  normal_side: string;
}

interface JournalDraftLine {
  id: string;
  accountCode: string;
  debit: string;
  credit: string;
  memo: string;
}

function isoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

export function AccountingAdminSection({
  currency,
  reports,
  onReloadReports,
}: {
  currency?: string;
  reports: Record<string, any> | null;
  onReloadReports: (from?: string, to?: string) => Promise<void>;
}) {
  const { locale } = useLocale();
  const tr = useUiTranslator();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [accounts, setAccounts] = useState<LedgerAccount[]>([]);
  const [entries, setEntries] = useState<Record<string, any>[]>([]);
  const [lines, setLines] = useState<Record<string, any>[]>([]);
  const [expenses, setExpenses] = useState<Record<string, any>[]>([]);

  const [jeDesc, setJeDesc] = useState('');
  const [jeDate, setJeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [draftLines, setDraftLines] = useState<JournalDraftLine[]>([
    { id: 'l1', accountCode: '1000', debit: '', credit: '', memo: '' },
    { id: 'l2', accountCode: '4000', debit: '', credit: '', memo: '' },
  ]);
  const [jeMsg, setJeMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [jeBusy, setJeBusy] = useState(false);

  const [expForm, setExpForm] = useState({
    category: 'Supplies & Ingredients',
    description: '',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    payment_method: 'bank_transfer',
  });
  const [expMsg, setExpMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [expBusy, setExpBusy] = useState(false);

  const loadExtras = async () => {
    const [accRes, jeRes, expRes] = await Promise.all([
      apiJson<{ data: LedgerAccount[] }>('/api/accounting/accounts').catch(() => ({ data: [] })),
      apiJson<{ entries: Record<string, any>[]; lines: Record<string, any>[] }>('/api/accounting/journal').catch(() => ({ entries: [], lines: [] })),
      apiJson<{ data: Record<string, any>[] }>('/api/expenses').catch(() => ({ data: [] })),
    ]);
    setAccounts(accRes.data ?? []);
    setEntries(jeRes.entries ?? []);
    setLines(jeRes.lines ?? []);
    setExpenses(expRes.data ?? []);
  };

  useEffect(() => {
    void loadExtras();
  }, []);

  const totalDebit = draftLines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
  const totalCredit = draftLines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
  const balanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.001;

  const submitJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setJeMsg(null);
    if (!balanced) {
      setJeMsg({ tone: 'danger', text: tr('Totals must be equal and greater than zero.') });
      return;
    }
    setJeBusy(true);
    try {
      const payloadLines = draftLines
        .filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
        .map((l) => ({
          accountCode: l.accountCode,
          debitCents: Math.round((Number(l.debit) || 0) * 100),
          creditCents: Math.round((Number(l.credit) || 0) * 100),
          memo: l.memo,
        }));
      await apiJson('/api/accounting/journal', {
        method: 'POST',
        body: JSON.stringify({ description: jeDesc.trim(), entryDate: jeDate, lines: payloadLines }),
      });
      setJeDesc('');
      setDraftLines([
        { id: crypto.randomUUID(), accountCode: '1000', debit: '', credit: '', memo: '' },
        { id: crypto.randomUUID(), accountCode: '4000', debit: '', credit: '', memo: '' },
      ]);
      setJeMsg({ tone: 'success', text: tr('Journal entry posted.') });
      await Promise.all([loadExtras(), onReloadReports(from, to)]);
    } catch (err) {
      setJeMsg({ tone: 'danger', text: err instanceof Error ? err.message : tr('Could not save changes.') });
    } finally {
      setJeBusy(false);
    }
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpMsg(null);
    setExpBusy(true);
    try {
      await apiJson('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          category: expForm.category,
          description: expForm.description.trim(),
          amount: Number(expForm.amount),
          date: expForm.date,
          payment_method: expForm.payment_method,
        }),
      });
      setExpForm((f) => ({ ...f, description: '', amount: '' }));
      setExpMsg({ tone: 'success', text: tr('Expense saved and posted to ledger.') });
      await Promise.all([loadExtras(), onReloadReports(from, to)]);
    } catch (err) {
      setExpMsg({ tone: 'danger', text: err instanceof Error ? err.message : tr('Could not save changes.') });
    } finally {
      setExpBusy(false);
    }
  };

  const summary = reports?.summary ?? {};
  const trialBalance = (reports?.trialBalance ?? []) as Record<string, any>[];
  const linesByEntry = new Map<string, Record<string, any>[]>();
  for (const line of lines) {
    const arr = linesByEntry.get(String(line.entry_id)) ?? [];
    arr.push(line);
    linesByEntry.set(String(line.entry_id), arr);
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card
        title={tr('Period Report')}
        subtitle={tr('Double-Entry Ledger & Trial Balance')}
      >
        <div className="ws-filter-bar" style={{ alignItems: 'end', marginBottom: 14 }}>
          <Field label={tr('From')}>
            <ChthDatePicker value={from} onChange={setFrom} locale={locale === 'fa' ? 'fa' : 'en'} />
          </Field>
          <Field label={tr('To')}>
            <ChthDatePicker value={to} onChange={setTo} locale={locale === 'fa' ? 'fa' : 'en'} />
          </Field>
          <Button variant="primary" size="sm" onClick={() => void onReloadReports(from, to)}>
            {tr('Apply')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { const t = isoDaysAgo(0); setFrom(t); setTo(t); void onReloadReports(t, t); }}>
            {tr('Today')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { const f = isoDaysAgo(7); const t = isoDaysAgo(0); setFrom(f); setTo(t); void onReloadReports(f, t); }}>
            {tr('Last 7 days')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { const f = isoDaysAgo(30); const t = isoDaysAgo(0); setFrom(f); setTo(t); void onReloadReports(f, t); }}>
            {tr('Last 30 days')}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => { setFrom(''); setTo(''); void onReloadReports('', ''); }}>
            {tr('All time')}
          </Button>
        </div>

        <StatGrid columns={4}>
          <Stat label={tr('Revenue')} value={formatCents(Number(summary.revenueCents || 0), { currency, locale })} tone="positive" />
          <Stat label={tr('Expenses')} value={formatCents(Number(summary.expenseCents || 0), { currency, locale })} tone="danger" />
          <Stat label={tr('Net income')} value={formatCents(Number(summary.netIncomeCents || 0), { currency, locale })} tone="accent" />
          <Stat label={tr('Orders count')} value={formatNumber(Number(summary.ordersCount || 0), locale)} hint={formatMoney(Number(summary.grossSales || 0), { currency, locale })} />
        </StatGrid>

        <div style={{ marginTop: 16, overflowX: 'auto' }}>
          <DataTable
            rowKey={(r) => String(r.code)}
            rows={trialBalance}
            columns={[
              {
                key: 'code',
                header: tr('Code'),
                render: (acc) => <strong className="tabular">{formatNumber(Number(acc.code), locale, { useGrouping: false })}</strong>,
              },
              {
                key: 'name',
                header: tr('Account'),
                render: (acc) => {
                  const typeLabel =
                    acc.account_type === 'asset' ? tr('Asset')
                      : acc.account_type === 'liability' ? tr('Liability')
                        : acc.account_type === 'equity' ? tr('Equity')
                          : acc.account_type === 'revenue' ? tr('Revenue')
                            : acc.account_type === 'expense' ? tr('Expense')
                              : String(acc.account_type);
                  return (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{tr(String(acc.name))}</span>
                      <Badge>{typeLabel}</Badge>
                    </span>
                  );
                },
              },
              {
                key: 'debit',
                header: tr('Debit'),
                align: 'right',
                render: (acc) => <span className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatCents(Number(acc.debit_cents || 0), { currency, locale })}</span>,
              },
              {
                key: 'credit',
                header: tr('Credit'),
                align: 'right',
                render: (acc) => <span className="tabular" style={{ whiteSpace: 'nowrap' }}>{formatCents(Number(acc.credit_cents || 0), { currency, locale })}</span>,
              },
            ]}
          />
        </div>
      </Card>

      <Card
        title={tr('Manual Journal Entry')}
        subtitle={tr('Balanced double-entry lines are required before posting')}
      >
        <form onSubmit={(e) => void submitJournal(e)} style={{ display: 'grid', gap: 12 }}>
          {jeMsg && <Notice tone={jeMsg.tone}>{jeMsg.text}</Notice>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            <Field label={tr('Description')}>
              <Input value={jeDesc} onChange={(e) => setJeDesc(e.target.value)} required />
            </Field>
            <Field label={tr('Date')}>
              <ChthDatePicker value={jeDate} onChange={setJeDate} required locale={locale === 'fa' ? 'fa' : 'en'} />
            </Field>
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            {draftLines.map((line, idx) => (
              <div key={line.id} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8, alignItems: 'end', minWidth: 0 }}>
                <Field label={idx === 0 ? tr('Account') : ''}>
                  <ChthCombobox
                    value={line.accountCode}
                    onChange={(v) => setDraftLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, accountCode: v } : l)))}
                    options={accounts.map((acc) => ({
                      value: acc.code,
                      label: `${formatNumber(Number(acc.code), locale, { useGrouping: false })} · ${tr(acc.name)}`,
                    }))}
                  />
                </Field>
                <Field label={idx === 0 ? tr('Debit') : ''}>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={line.debit}
                    onChange={(e) => setDraftLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, debit: e.target.value, credit: e.target.value ? '' : l.credit } : l)))}
                  />
                </Field>
                <Field label={idx === 0 ? tr('Credit') : ''}>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={line.credit}
                    onChange={(e) => setDraftLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, credit: e.target.value, debit: e.target.value ? '' : l.debit } : l)))}
                  />
                </Field>
                <Field label={idx === 0 ? tr('Memo') : ''}>
                  <Input
                    value={line.memo}
                    onChange={(e) => setDraftLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, memo: e.target.value } : l)))}
                  />
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={draftLines.length <= 2}
                  onClick={() => setDraftLines((prev) => prev.filter((l) => l.id !== line.id))}
                  aria-label={tr('Delete')}
                  style={{ justifySelf: 'start' }}
                >
                  <Trash2 width={15} height={15} aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<Plus width={15} height={15} />}
                onClick={() => setDraftLines((prev) => [...prev, { id: crypto.randomUUID(), accountCode: accounts[0]?.code || '1000', debit: '', credit: '', memo: '' }])}
              >
                {tr('Add line')}
              </Button>
              <Badge tone={balanced ? 'success' : 'danger'}>
                {balanced ? tr('Balanced') : tr('Out of balance')} · {tr('Debit')} {formatMoney(totalDebit, { currency, locale })} / {tr('Credit')} {formatMoney(totalCredit, { currency, locale })}
              </Badge>
            </div>
            <Button type="submit" variant="primary" disabled={!balanced || jeBusy} loading={jeBusy}>
              {tr('Post journal entry')}
            </Button>
          </div>
        </form>
      </Card>

      <Card title={tr('Record Expense')}>
        <form onSubmit={(e) => void submitExpense(e)} style={{ display: 'grid', gap: 10 }}>
          {expMsg && <Notice tone={expMsg.tone}>{expMsg.text}</Notice>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, alignItems: 'end' }}>
            <Field label={tr('Category')}>
              <ChthSelect
                value={expForm.category}
                onChange={(v) => setExpForm((f) => ({ ...f, category: v }))}
                options={[
                  { value: 'Supplies & Ingredients', label: tr('Supplies & Ingredients') },
                  { value: 'Rent & Utilities', label: tr('Rent & Utilities') },
                  { value: 'Maintenance', label: tr('Maintenance') },
                  { value: 'Marketing', label: tr('Marketing') },
                  { value: 'Operating Expenses', label: tr('Operating Expenses') },
                ]}
              />
            </Field>
            <Field label={tr('Description')}>
              <Input value={expForm.description} onChange={(e) => setExpForm((f) => ({ ...f, description: e.target.value }))} required />
            </Field>
            <Field label={tr('Amount')}>
              <Input type="number" min="1" step="1" value={expForm.amount} onChange={(e) => setExpForm((f) => ({ ...f, amount: e.target.value }))} required />
            </Field>
            <Field label={tr('Date')}>
              <ChthDatePicker value={expForm.date} onChange={(v) => setExpForm((f) => ({ ...f, date: v }))} required locale={locale === 'fa' ? 'fa' : 'en'} />
            </Field>
            <Field label={tr('Payment method')}>
              <ChthSelect
                value={expForm.payment_method}
                onChange={(v) => setExpForm((f) => ({ ...f, payment_method: v }))}
                options={[
                  { value: 'bank_transfer', label: tr('Bank transfer') },
                  { value: 'cash', label: tr('Cash') },
                ]}
              />
            </Field>
            <Button type="submit" variant="primary" disabled={expBusy} loading={expBusy}>
              {tr('Record Expense')}
            </Button>
          </div>
        </form>

        <div style={{ marginTop: 14 }}>
          <DataTable
            rowKey={(r) => String(r.id)}
            rows={expenses}
            empty={<p style={{ opacity: 0.75, margin: 0 }}>{tr('No expenses recorded yet.')}</p>}
            columns={[
              { key: 'date', header: tr('Date'), render: (r) => formatDisplayDate(String(r.date), locale === 'fa' ? 'fa' : 'en') },
              { key: 'cat', header: tr('Category'), render: (r) => <Badge>{tr(String(r.category))}</Badge> },
              { key: 'desc', header: tr('Description'), render: (r) => String(r.description) },
              { key: 'pm', header: tr('Payment method'), render: (r) => (r.payment_method === 'cash' ? tr('Cash') : tr('Bank transfer')) },
              { key: 'amt', header: tr('Amount'), align: 'right', render: (r) => <span className="tabular">{formatMoney(Number(r.amount || 0), { currency, locale })}</span> },
            ]}
          />
        </div>
      </Card>

      <Card title={tr('Recent Journal Entries')}>
        {entries.length === 0 ? (
          <p style={{ opacity: 0.75, margin: 0 }}>{tr('No journal entries yet.')}</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {entries.slice(0, 20).map((entry) => {
              const entryLines = linesByEntry.get(String(entry.id)) ?? [];
              return (
                <div key={String(entry.id)} className="ws-order-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <strong>{String(entry.description)}</strong>
                    <span style={{ fontSize: 12, color: 'var(--ws-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Badge>{tr(`Ref: ${String(entry.reference_type)}`)}</Badge>
                      <span>{formatDisplayDate(String(entry.entry_date), locale === 'fa' ? 'fa' : 'en')}</span>
                    </span>
                  </div>
                  <div style={{ display: 'grid', gap: 4, fontSize: 13, borderBlockStart: '1px dashed var(--chth-ink-border)', paddingBlockStart: 8 }}>
                    {entryLines.map((l) => (
                      <div key={String(l.id)} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span className="tabular">{formatNumber(Number(l.account_code), locale, { useGrouping: false })} {l.memo ? `· ${String(l.memo)}` : ''}</span>
                        <span className="tabular" style={{ fontWeight: 600 }}>
                          {Number(l.debit_cents) > 0 ? `${tr('Debit')} ${formatCents(Number(l.debit_cents), { currency, locale })}` : `${tr('Credit')} ${formatCents(Number(l.credit_cents), { currency, locale })}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
