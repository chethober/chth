import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, KitEmptyState, Notice, useLocale } from '@chth/ui';
import { Building2, ClipboardList, MessageSquare, Users, Utensils } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { formatToman, toPersianDigits } from '../src/logic.ts';
import { cafeRepo } from './repo.ts';

type AdminSection = 'tables' | 'branches' | 'club' | 'ops' | 'reviews';

export default function CafeAdminPanel() {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const digits = (v: string | number) => (lang === 'fa' ? toPersianDigits(v) : String(v));

  const [section, setSection] = useState<AdminSection>('tables');
  const [tables, setTables] = useState<Record<string, any>[]>([]);
  const [branches, setBranches] = useState<Record<string, any>[]>([]);
  const [members, setMembers] = useState<Record<string, any>[]>([]);
  const [cashCounts, setCashCounts] = useState<Record<string, any>[]>([]);
  const [waste, setWaste] = useState<Record<string, any>[]>([]);
  const [forecast, setForecast] = useState<Record<string, any>[]>([]);
  const [reviews, setReviews] = useState<Record<string, any>[]>([]);

  const [tableForm, setTableForm] = useState({ label: '', zone: 'Main', seats: '4' });
  const [branchForm, setBranchForm] = useState({ name: '', address: '' });
  const [clubForm, setClubForm] = useState({ phone: '', name: '', birthday_jalali: '' });
  const [cashForm, setCashForm] = useState({ expected_cash: '0', counted_cash: '0', notes: '' });
  const [wasteForm, setWasteForm] = useState({ item_name: '', quantity: '1', cost: '0', reason: '' });
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = async () => {
    const [tb, br, cl, cc, ws, pf, rv] = await Promise.all([
      cafeRepo.listTables().catch(() => ({ data: [] })),
      cafeRepo.listBranches().catch(() => ({ data: [] })),
      cafeRepo.listClub().catch(() => ({ data: [] })),
      cafeRepo.listCashCounts().catch(() => ({ data: [] })),
      cafeRepo.listWaste().catch(() => ({ data: [] })),
      cafeRepo.getPrepForecast().catch(() => ({ data: [] })),
      cafeRepo.listReviews().catch(() => ({ data: [] })),
    ]);
    setTables(tb.data ?? []);
    setBranches(br.data ?? []);
    setMembers(cl.data ?? []);
    setCashCounts(cc.data ?? []);
    setWaste(ws.data ?? []);
    setForecast(pf.data ?? []);
    setReviews(rv.data ?? []);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(['tables', 'branches', 'club', 'ops', 'reviews'] as const).map((s) => (
          <Button key={s} size="sm" variant={section === s ? 'primary' : 'secondary'} onClick={() => setSection(s)}>
            {s === 'tables' ? t.tables_qr : s === 'branches' ? t.branches : s === 'club' ? t.club_members : s === 'ops' ? t.ops_cash : t.reviews}
          </Button>
        ))}
      </div>

      {msg && <Notice tone="success">{msg}</Notice>}

      {section === 'tables' && (
        <Card title={t.tables_qr} action={<Utensils width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void cafeRepo
                .createTable({ label: tableForm.label, zone: tableForm.zone, seats: Number(tableForm.seats) })
                .then((res) => {
                  setMsg(`QR slug: ${res.qr_code_slug}`);
                  setTableForm({ label: '', zone: 'Main', seats: '4' });
                  void loadAll();
                });
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 14 }}
          >
            <Field label={lang === 'fa' ? 'نام میز' : 'Table Label'}>
              <Input value={tableForm.label} onChange={(e) => setTableForm({ ...tableForm, label: e.target.value })} required />
            </Field>
            <Field label={lang === 'fa' ? 'بخش' : 'Zone'}>
              <Input value={tableForm.zone} onChange={(e) => setTableForm({ ...tableForm, zone: e.target.value })} />
            </Field>
            <Field label={lang === 'fa' ? 'ظرفیت' : 'Seats'}>
              <Input type="number" value={tableForm.seats} onChange={(e) => setTableForm({ ...tableForm, seats: e.target.value })} />
            </Field>
            <Button variant="primary" type="submit">{lang === 'fa' ? 'افزودن میز' : 'Add Table'}</Button>
          </form>
          {tables.length === 0 ? (
            <KitEmptyState title={lang === 'fa' ? 'هنوز میزی تعریف نشده' : 'No tables yet'} />
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {tables.map((tb) => (
                <div key={tb.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--chth-line)' }}>
                  <span><strong>{tb.label}</strong> · {tb.zone} ({digits(tb.seats)})</span>
                  <Badge><span dir="ltr">?table={tb.qr_code_slug}</span></Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {section === 'branches' && (
        <Card title={t.branches} action={<Building2 width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void cafeRepo.saveBranch({ name: branchForm.name, address: branchForm.address }).then(() => {
                setBranchForm({ name: '', address: '' });
                setMsg(lang === 'fa' ? 'شعبه ذخیره شد' : 'Branch saved');
                void loadAll();
              });
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 14 }}
          >
            <Field label={lang === 'fa' ? 'نام شعبه' : 'Branch Name'}>
              <Input value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} required />
            </Field>
            <Field label={lang === 'fa' ? 'نشانی' : 'Address'}>
              <Input value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} />
            </Field>
            <Button variant="primary" type="submit">{lang === 'fa' ? 'ثبت شعبه' : 'Save Branch'}</Button>
          </form>
          {branches.map((br) => (
            <div key={br.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <span><strong>{br.name}</strong> · {br.address || br.slug}</span>
              <Badge tone="accent">{br.timezone}</Badge>
            </div>
          ))}
        </Card>
      )}

      {section === 'club' && (
        <Card title={t.club_members} action={<Users width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void cafeRepo.enrollClub({ ...clubForm, telegram_opt_in: true }).then((r) => {
                setClubForm({ phone: '', name: '', birthday_jalali: '' });
                setMsg(`Referral: ${r.referral_code}`);
                void loadAll();
              });
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 14 }}
          >
            <Field label={lang === 'fa' ? 'موبایل' : 'Phone'}>
              <Input value={clubForm.phone} onChange={(e) => setClubForm({ ...clubForm, phone: e.target.value })} required />
            </Field>
            <Field label={lang === 'fa' ? 'نام' : 'Name'}>
              <Input value={clubForm.name} onChange={(e) => setClubForm({ ...clubForm, name: e.target.value })} />
            </Field>
            <Field label={lang === 'fa' ? 'تولد شمسی' : 'Birthday (Jalali)'}>
              <Input value={clubForm.birthday_jalali} onChange={(e) => setClubForm({ ...clubForm, birthday_jalali: e.target.value })} placeholder="1375-06-15" />
            </Field>
            <Button variant="primary" type="submit">{lang === 'fa' ? 'ثبت عضو' : 'Enroll Member'}</Button>
          </form>
          {members.length === 0 ? (
            <KitEmptyState title={lang === 'fa' ? 'عضوی ثبت نشده' : 'No club members yet'} />
          ) : (
            members.map((m) => (
              <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--chth-line)', flexWrap: 'wrap', gap: 8 }}>
                <span><strong>{m.name || m.phone}</strong> · {m.phone} · {m.referral_code}</span>
                <Badge tone="accent">{m.tier} · {digits(m.visits)} / {digits(m.stamps)}★</Badge>
              </div>
            ))
          )}
        </Card>
      )}

      {section === 'ops' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={lang === 'fa' ? 'بستن صندوق پایان روز' : 'End-of-Day Cash Count'} action={<ClipboardList width={18} height={18} />}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void cafeRepo
                  .createCashCount({
                    expected_cash: Number(cashForm.expected_cash),
                    counted_cash: Number(cashForm.counted_cash),
                    notes: cashForm.notes,
                  })
                  .then((r) => {
                    setMsg(`Variance: ${formatToman(r.variance, lang)}`);
                    void loadAll();
                  });
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 12 }}
            >
              <Field label={lang === 'fa' ? 'مبلغ انتظاری' : 'Expected Cash'}>
                <Input type="number" value={cashForm.expected_cash} onChange={(e) => setCashForm({ ...cashForm, expected_cash: e.target.value })} />
              </Field>
              <Field label={lang === 'fa' ? 'شمارش واقعی' : 'Counted Cash'}>
                <Input type="number" value={cashForm.counted_cash} onChange={(e) => setCashForm({ ...cashForm, counted_cash: e.target.value })} />
              </Field>
              <Field label={lang === 'fa' ? 'توضیح' : 'Notes'}>
                <Input value={cashForm.notes} onChange={(e) => setCashForm({ ...cashForm, notes: e.target.value })} />
              </Field>
              <Button variant="primary" type="submit">{lang === 'fa' ? 'ثبت شمارش' : 'Log Count'}</Button>
            </form>
            {cashCounts.map((cc) => (
              <div key={cc.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
                <span>{cc.count_date} · {cc.notes}</span>
                <Badge tone={Number(cc.variance) === 0 ? 'success' : 'warning'}>{formatToman(cc.variance, lang)}</Badge>
              </div>
            ))}
          </Card>

          <Card title={lang === 'fa' ? 'ضایعات و پیش‌بینی آماده‌سازی' : 'Waste Log & Prep Forecast'}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void cafeRepo
                  .createWaste({ item_name: wasteForm.item_name, quantity: Number(wasteForm.quantity), cost: Number(wasteForm.cost), reason: wasteForm.reason })
                  .then(() => {
                    setWasteForm({ item_name: '', quantity: '1', cost: '0', reason: '' });
                    void loadAll();
                  });
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 12 }}
            >
              <Field label={lang === 'fa' ? 'قلم' : 'Item'}>
                <Input value={wasteForm.item_name} onChange={(e) => setWasteForm({ ...wasteForm, item_name: e.target.value })} required />
              </Field>
              <Field label={lang === 'fa' ? 'تعداد' : 'Qty'}>
                <Input type="number" value={wasteForm.quantity} onChange={(e) => setWasteForm({ ...wasteForm, quantity: e.target.value })} />
              </Field>
              <Field label={lang === 'fa' ? 'علت' : 'Reason'}>
                <Input value={wasteForm.reason} onChange={(e) => setWasteForm({ ...wasteForm, reason: e.target.value })} />
              </Field>
              <Button type="submit" variant="secondary">{lang === 'fa' ? 'ثبت ضایعات' : 'Log Waste'}</Button>
            </form>
            {waste.slice(0, 5).map((w) => (
              <div key={w.id} style={{ fontSize: 13, padding: '4px 0' }}>
                {w.item_name} × {digits(w.quantity)} ({w.reason})
              </div>
            ))}
            {forecast.length > 0 && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--chth-line)' }}>
                <strong>{lang === 'fa' ? 'پیشنهاد آماده‌سازی امروز:' : "Today's Prep Forecast:"}</strong>
                {forecast.map((f) => (
                  <div key={f.itemName} style={{ fontSize: 13 }}>
                    {f.itemName}: {digits(f.recommendedPrep)}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {section === 'reviews' && (
        <Card title={t.reviews} action={<MessageSquare width={18} height={18} />}>
          {reviews.length === 0 ? (
            <KitEmptyState title={lang === 'fa' ? 'هنوز نظری ثبت نشده' : 'No reviews yet'} />
          ) : (
            reviews.map((rv) => (
              <div key={rv.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--chth-line)', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong>{rv.customer_name}</strong> · {'★'.repeat(Number(rv.rating || 5))}
                  <div style={{ fontSize: 12, opacity: 0.78 }}>{rv.comment}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {Number(rv.routed_to_inbox) === 1 && <Badge tone="success">Inbox</Badge>}
                  {Number(rv.low_rating_alerted) === 1 && <Badge tone="danger">Alert</Badge>}
                </div>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}
