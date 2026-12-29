import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, ChthSelect, ChthTimePicker, EmptyState, Field, Input, Notice, QrCodeSvg, SortableList, WorkspaceTabs, useLocale } from '@chth/ui';
import { Building2, ClipboardList, Clock, MessageSquare, Package, Percent, Plus, QrCode, Trash2, Users, Utensils } from 'lucide-react';
import faCopy from '../src/i18n/fa.json';
import enCopy from '../src/i18n/en.json';
import { formatToman, toPersianDigits } from '../src/logic.ts';
import { cafeRepo } from './repo.ts';

type AdminSection = 'menu' | 'promos' | 'appearance' | 'purchasing' | 'tables' | 'branches' | 'club' | 'ops' | 'reviews';

const PAPER_TONES = ['warm', 'ivory', 'espresso', 'mint', 'blueprint', 'terracotta', 'ink'] as const;

export default function CafeAdminPanel() {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';
  const t = lang === 'fa' ? faCopy : enCopy;
  const digits = (v: string | number) => (lang === 'fa' ? toPersianDigits(v) : String(v));

  const [section, setSection] = useState<AdminSection>('menu');
  const [menuItems, setMenuItems] = useState<Record<string, any>[]>([]);
  const [promos, setPromos] = useState<Record<string, any>[]>([]);
  const [settings, setSettings] = useState<Record<string, any> | null>(null);
  const [hours, setHours] = useState<Record<string, any>[]>([]);
  const [stockItems, setStockItems] = useState<Record<string, any>[]>([]);
  const [suppliers, setSuppliers] = useState<Record<string, any>[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<Record<string, any>[]>([]);
  const [poLines, setPoLines] = useState<Record<string, any>[]>([]);
  const [tables, setTables] = useState<Record<string, any>[]>([]);
  const [branches, setBranches] = useState<Record<string, any>[]>([]);
  const [members, setMembers] = useState<Record<string, any>[]>([]);
  const [cashCounts, setCashCounts] = useState<Record<string, any>[]>([]);
  const [waste, setWaste] = useState<Record<string, any>[]>([]);
  const [forecast, setForecast] = useState<Record<string, any>[]>([]);
  const [reviews, setReviews] = useState<Record<string, any>[]>([]);

  const [variantDraft, setVariantDraft] = useState<{ itemId: string; group_name: string; name: string; price_modifier: string }>({
    itemId: '',
    group_name: 'Size',
    name: '',
    price_modifier: '0',
  });
  const [promoForm, setPromoForm] = useState({ name: '', kind: 'percent', value: '15', start_time: '', end_time: '' });
  const [poForm, setPoForm] = useState({ supplier_id: '', stock_item_id: '', quantity: '1', unit_cost: '0', notes: '' });
  const [tableForm, setTableForm] = useState({ label: '', zone: 'Main', seats: '4' });
  const [branchForm, setBranchForm] = useState({ name: '', address: '' });
  const [clubForm, setClubForm] = useState({ phone: '', name: '', birthday_jalali: '' });
  const [cashForm, setCashForm] = useState({ expected_cash: '0', counted_cash: '0', notes: '' });
  const [wasteForm, setWasteForm] = useState({ item_name: '', quantity: '1', cost: '0', reason: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = async () => {
    const [mn, pr, st, brd, stk, sup, po, tb, br, cl, cc, ws, pf, rv] = await Promise.all([
      cafeRepo.getMenu('main').catch(() => ({ items: [] })),
      cafeRepo.listPromotions().catch(() => ({ data: [] })),
      cafeRepo.getSettings().catch(() => ({ data: null })),
      cafeRepo.getBranding(lang).catch(() => ({ profile: null, hours: [] })),
      cafeRepo.listStock().catch(() => ({ data: [] })),
      cafeRepo.listSuppliers().catch(() => ({ data: [] })),
      cafeRepo.listPurchaseOrders().catch(() => ({ data: [], lines: [] })),
      cafeRepo.listTables().catch(() => ({ data: [] })),
      cafeRepo.listBranches().catch(() => ({ data: [] })),
      cafeRepo.listClub().catch(() => ({ data: [] })),
      cafeRepo.listCashCounts().catch(() => ({ data: [] })),
      cafeRepo.listWaste().catch(() => ({ data: [] })),
      cafeRepo.getPrepForecast().catch(() => ({ data: [] })),
      cafeRepo.listReviews().catch(() => ({ data: [] })),
    ]);
    setMenuItems(mn.items ?? []);
    setPromos(pr.data ?? []);
    setSettings(st.data ?? null);
    setHours(brd.hours ?? []);
    setStockItems(stk.data ?? []);
    setSuppliers(sup.data ?? []);
    setPurchaseOrders(po.data ?? []);
    setPoLines(po.lines ?? []);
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
  }, [lang]);

  const addVariant = async (item: Record<string, any>) => {
    if (!variantDraft.name.trim()) return;
    const existing = Array.isArray(item.variants) ? item.variants : [];
    const next = [
      ...existing,
      {
        group_name: variantDraft.group_name.trim() || 'Option',
        name: variantDraft.name.trim(),
        price_modifier: Number(variantDraft.price_modifier || 0),
      },
    ];
    await cafeRepo.updateCatalogItem(String(item.id), { variants: next });
    setVariantDraft({ itemId: '', group_name: 'Size', name: '', price_modifier: '0' });
    setMsg(lang === 'fa' ? 'گزینه ذخیره شد.' : 'Option saved.');
    await loadAll();
  };

  const appearanceObj = (() => {
    try {
      return settings?.appearance_json ? JSON.parse(String(settings.appearance_json)) : {};
    } catch {
      return {};
    }
  })();

  const navButtons: { id: AdminSection; label: string }[] = [
    { id: 'menu', label: t.menu_options },
    { id: 'promos', label: t.promotions },
    { id: 'appearance', label: t.hours_appearance },
    { id: 'purchasing', label: t.purchasing },
    { id: 'tables', label: t.tables_qr },
    { id: 'branches', label: t.branches },
    { id: 'club', label: t.club_members },
    { id: 'ops', label: t.ops_cash },
    { id: 'reviews', label: t.reviews },
  ];

  const stockNameById = new Map(stockItems.map((s) => [String(s.id), String(s.name)]));
  const supplierNameById = new Map(suppliers.map((s) => [String(s.id), String(s.name)]));
  const poLinesByOrder = new Map<string, Record<string, any>[]>();
  for (const l of poLines) {
    const arr = poLinesByOrder.get(String(l.purchase_order_id)) ?? [];
    arr.push(l);
    poLinesByOrder.set(String(l.purchase_order_id), arr);
  }

  const weekdayName = (wd: number) => {
    const faNames = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
    const enNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return (lang === 'fa' ? faNames : enNames)[wd] || String(wd);
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <WorkspaceTabs
        label={lang === 'fa' ? 'بخش‌های مدیریت کافه' : 'Cafe admin sections'}
        value={section}
        onChange={setSection}
        tabs={navButtons}
      />

      {msg && <Notice tone="success">{msg}</Notice>}
      {err && <Notice tone="danger">{err}</Notice>}

      {section === 'menu' && (
        <Card
          title={t.menu_options}
          action={
            <a
              href="/menu"
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--ws-accent)' }}
            >
              <QrCode width={15} height={15} /> {t.qr_menu_link}
            </a>
          }
        >
          {menuItems.length === 0 ? (
            <EmptyState title={lang === 'fa' ? 'هنوز آیتم منویی ثبت نشده' : 'No menu items yet'} />
          ) : (
            <SortableList
              ids={menuItems.map((it) => String(it.id))}
              label={t.menu_options}
              onChange={(nextIds) => {
                const byId = new Map(menuItems.map((it) => [String(it.id), it]));
                const reordered = nextIds.map((id) => byId.get(id)).filter(Boolean) as Record<string, any>[];
                setMenuItems(reordered);
                void Promise.all(
                  nextIds.map((id, idx) => cafeRepo.updateCatalogItem(id, { display_order: idx })),
                ).then(() => loadAll());
              }}
              render={(id) => {
                const item = menuItems.find((m) => String(m.id) === id);
                if (!item) return { title: id, name: id };
                return {
                  name: String(item.name),
                  title: (
                    <>
                      <strong>{item.name}</strong>
                      <Badge tone={item.is_sold_out ? 'danger' : 'accent'}>
                        {item.is_sold_out ? t.sold_out : formatToman(Number(item.effective_price ?? item.base_price), lang)}
                      </Badge>
                    </>
                  ),
                  aside: (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Button
                        size="sm"
                        variant={item.is_sold_out ? 'primary' : 'secondary'}
                        onClick={() => void cafeRepo.toggle86(String(item.id)).then(() => loadAll())}
                      >
                        {item.is_sold_out ? t.in_stock : t.sold_out}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Plus width={14} height={14} />}
                        onClick={() => setVariantDraft({ itemId: String(item.id), group_name: 'Size', name: '', price_modifier: '0' })}
                      >
                        {t.add_variant}
                      </Button>
                    </div>
                  ),
                  extra: (
                    <>
                      {Array.isArray(item.variants) && item.variants.length > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6 }}>
                          {item.variants.map((v: Record<string, any>) => (
                            <Badge key={String(v.id || v.name)}>
                              {v.group_name}: {v.name} {Number(v.price_modifier) ? `(+${formatToman(Number(v.price_modifier), lang)})` : ''}
                            </Badge>
                          ))}
                        </div>
                      )}
                      {variantDraft.itemId === String(item.id) && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', paddingTop: 8 }}>
                          <Field label={lang === 'fa' ? 'گروه' : 'Group'}>
                            <Input value={variantDraft.group_name} onChange={(e) => setVariantDraft((d) => ({ ...d, group_name: e.target.value }))} />
                          </Field>
                          <Field label={lang === 'fa' ? 'نام گزینه' : 'Option name'}>
                            <Input value={variantDraft.name} onChange={(e) => setVariantDraft((d) => ({ ...d, name: e.target.value }))} />
                          </Field>
                          <Field label={lang === 'fa' ? 'افزایش قیمت (تومان)' : 'Price delta'}>
                            <Input type="number" value={variantDraft.price_modifier} onChange={(e) => setVariantDraft((d) => ({ ...d, price_modifier: e.target.value }))} />
                          </Field>
                          <Button size="sm" variant="primary" onClick={() => void addVariant(item)}>{lang === 'fa' ? 'ذخیره' : 'Save'}</Button>
                        </div>
                      )}
                    </>
                  ),
                };
              }}
            />
          )}
        </Card>
      )}

      {section === 'promos' && (
        <Card title={t.promotions} action={<Percent width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setErr(null);
              void cafeRepo
                .createPromotion({
                  name: promoForm.name.trim(),
                  kind: promoForm.kind,
                  value: Number(promoForm.value || 0),
                  start_time: promoForm.start_time,
                  end_time: promoForm.end_time,
                  active: true,
                })
                .then(() => {
                  setPromoForm({ name: '', kind: 'percent', value: '15', start_time: '', end_time: '' });
                  setMsg(lang === 'fa' ? 'کمپین ذخیره شد.' : 'Promotion created.');
                  return loadAll();
                })
                .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Failed'));
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 14 }}
          >
            <Field label={lang === 'fa' ? 'عنوان' : 'Name'}>
              <Input value={promoForm.name} onChange={(e) => setPromoForm((f) => ({ ...f, name: e.target.value }))} required />
            </Field>
            <Field label={lang === 'fa' ? 'نوع' : 'Kind'}>
              <ChthSelect
                value={promoForm.kind}
                onChange={(v) => setPromoForm((f) => ({ ...f, kind: v }))}
                options={[
                  { value: 'percent', label: lang === 'fa' ? 'درصدی' : 'Percent' },
                  { value: 'fixed', label: lang === 'fa' ? 'مبلغ ثابت' : 'Fixed' },
                ]}
              />
            </Field>
            <Field label={lang === 'fa' ? 'مقدار' : 'Value'}>
              <Input type="number" min="1" value={promoForm.value} onChange={(e) => setPromoForm((f) => ({ ...f, value: e.target.value }))} required />
            </Field>
            <Field label={lang === 'fa' ? 'از ساعت' : 'Start'}>
              <ChthTimePicker value={promoForm.start_time} onChange={(v) => setPromoForm((f) => ({ ...f, start_time: v }))} locale={lang} />
            </Field>
            <Field label={lang === 'fa' ? 'تا ساعت' : 'End'}>
              <ChthTimePicker value={promoForm.end_time} onChange={(v) => setPromoForm((f) => ({ ...f, end_time: v }))} locale={lang} />
            </Field>
            <Button variant="primary" type="submit">{lang === 'fa' ? 'افزودن' : 'Add'}</Button>
          </form>
          {promos.length === 0 ? (
            <EmptyState title={lang === 'fa' ? 'تخفیفی ثبت نشده' : 'No promotions yet'} />
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {promos.map((p) => (
                <div key={String(p.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid var(--chth-line)', flexWrap: 'wrap' }}>
                  <div>
                    <strong>{p.name}</strong>{' '}
                    <Badge tone={Number(p.active) ? 'positive' : 'neutral'}>
                      {p.kind === 'fixed' ? formatToman(Number(p.value), lang) : `${digits(p.value)}%`}
                    </Badge>
                    {(p.start_time || p.end_time) && <span style={{ fontSize: 12, opacity: 0.75 }}> · {p.start_time}–{p.end_time}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void cafeRepo.updatePromotion(String(p.id), { active: Number(p.active) ? 0 : 1 }).then(() => loadAll())}
                    >
                      {Number(p.active) ? (lang === 'fa' ? 'غیرفعال' : 'Pause') : (lang === 'fa' ? 'فعال' : 'Activate')}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger-ghost"
                      icon={<Trash2 width={14} height={14} />}
                      onClick={() => void cafeRepo.deletePromotion(String(p.id)).then(() => loadAll())}
                    >
                      {lang === 'fa' ? 'حذف' : 'Delete'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {section === 'appearance' && settings && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title={t.hours_appearance} action={<Clock width={18} height={18} />}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setErr(null);
                void Promise.all([
                  cafeRepo.saveSettings({
                    shout_out: settings.shout_out || '',
                    brand_primary: settings.brand_primary || '#d97706',
                    appearance_json: JSON.stringify(appearanceObj),
                  }),
                  cafeRepo.saveBranding({ hours }),
                ])
                  .then(() => {
                    setMsg(lang === 'fa' ? 'ساعات کاری و ظاهر ذخیره شد.' : 'Hours and appearance saved.');
                    return loadAll();
                  })
                  .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Failed'));
              }}
              style={{ display: 'grid', gap: 12 }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                <Field label={lang === 'fa' ? 'پیام بالای منو' : 'Shout-out banner'}>
                  <Input value={settings.shout_out || ''} onChange={(e) => setSettings({ ...settings, shout_out: e.target.value })} />
                </Field>
                <Field label={lang === 'fa' ? 'رنگ اصلی برند' : 'Brand accent'}>
                  <Input type="color" value={settings.brand_primary || '#d97706'} onChange={(e) => setSettings({ ...settings, brand_primary: e.target.value })} />
                </Field>
                <Field label={lang === 'fa' ? 'تم کاغذی منو' : 'Paper tone'}>
                  <ChthSelect
                    value={String(appearanceObj.paperTone || 'warm')}
                    onChange={(v) =>
                      setSettings({
                        ...settings,
                        appearance_json: JSON.stringify({ ...appearanceObj, paperTone: v }),
                      })
                    }
                    options={PAPER_TONES.map((tone) => ({ value: tone, label: tone }))}
                  />
                </Field>
              </div>

              <div style={{ display: 'grid', gap: 6 }}>
                <strong>{lang === 'fa' ? 'ساعات کاری هفته' : 'Weekly opening hours'}</strong>
                {hours.map((h, idx) => (
                  <div key={h.weekday} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
                    <span style={{ minWidth: 80, fontWeight: 600 }}>{weekdayName(Number(h.weekday))}</span>
                    <ChthTimePicker
                      style={{ width: 120 }}
                      value={h.open_time || '09:00'}
                      onChange={(v) => setHours((prev) => prev.map((row, i) => (i === idx ? { ...row, open_time: v } : row)))}
                      locale={lang}
                      aria-label={lang === 'fa' ? 'ساعت باز شدن' : 'Open time'}
                    />
                    <span>–</span>
                    <ChthTimePicker
                      style={{ width: 120 }}
                      value={h.close_time || '22:00'}
                      onChange={(v) => setHours((prev) => prev.map((row, i) => (i === idx ? { ...row, close_time: v } : row)))}
                      locale={lang}
                      aria-label={lang === 'fa' ? 'ساعت بسته شدن' : 'Close time'}
                    />
                    <Button
                      size="sm"
                      type="button"
                      variant={Number(h.is_closed) ? 'danger' : 'secondary'}
                      onClick={() => setHours((prev) => prev.map((row, i) => (i === idx ? { ...row, is_closed: Number(row.is_closed) ? 0 : 1 } : row)))}
                    >
                      {Number(h.is_closed) ? (lang === 'fa' ? 'تعطیل' : 'Closed') : (lang === 'fa' ? 'باز' : 'Open')}
                    </Button>
                  </div>
                ))}
              </div>
              <div>
                <Button variant="primary" type="submit">{lang === 'fa' ? 'ذخیره تغییرات' : 'Save changes'}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {section === 'purchasing' && (
        <Card title={t.purchasing} action={<Package width={18} height={18} />}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!poForm.stock_item_id) return;
              setErr(null);
              void cafeRepo
                .createPurchaseOrder({
                  supplier_id: poForm.supplier_id || null,
                  notes: poForm.notes,
                  lines: [{ stock_item_id: poForm.stock_item_id, quantity: Number(poForm.quantity || 1), unit_cost: Number(poForm.unit_cost || 0) }],
                })
                .then(() => {
                  setPoForm({ supplier_id: '', stock_item_id: '', quantity: '1', unit_cost: '0', notes: '' });
                  setMsg(lang === 'fa' ? 'سفارش خرید ثبت شد.' : 'Purchase order created.');
                  return loadAll();
                })
                .catch((e2) => setErr(e2 instanceof Error ? e2.message : 'Failed'));
            }}
            style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 14 }}
          >
            <Field label={lang === 'fa' ? 'تأمین‌کننده' : 'Supplier'}>
              <ChthSelect
                value={poForm.supplier_id}
                onChange={(v) => setPoForm((f) => ({ ...f, supplier_id: v }))}
                options={[
                  { value: '', label: lang === 'fa' ? 'انتخاب...' : 'Select...' },
                  ...suppliers.map((s) => ({ value: String(s.id), label: String(s.name) })),
                ]}
              />
            </Field>
            <Field label={lang === 'fa' ? 'قلم انبار' : 'Stock item'}>
              <ChthSelect
                value={poForm.stock_item_id}
                onChange={(v) => setPoForm((f) => ({ ...f, stock_item_id: v }))}
                required
                options={[
                  { value: '', label: lang === 'fa' ? 'انتخاب...' : 'Select...' },
                  ...stockItems.map((s) => ({ value: String(s.id), label: String(s.name) })),
                ]}
              />
            </Field>
            <Field label={lang === 'fa' ? 'مقدار' : 'Qty'}>
              <Input type="number" min="0.1" step="0.1" value={poForm.quantity} onChange={(e) => setPoForm((f) => ({ ...f, quantity: e.target.value }))} required />
            </Field>
            <Field label={lang === 'fa' ? 'قیمت واحد' : 'Unit cost'}>
              <Input type="number" min="0" value={poForm.unit_cost} onChange={(e) => setPoForm((f) => ({ ...f, unit_cost: e.target.value }))} />
            </Field>
            <Button variant="primary" type="submit">{t.po_create}</Button>
          </form>

          {purchaseOrders.length === 0 ? (
            <EmptyState title={lang === 'fa' ? 'سفارش خریدی ثبت نشده' : 'No purchase orders yet'} />
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {purchaseOrders.map((po) => {
                const lines = poLinesByOrder.get(String(po.id)) ?? [];
                const statusLabel =
                  po.status === 'received' ? t.po_received
                    : po.status === 'sent' ? t.po_sent
                      : po.status === 'cancelled' ? t.po_cancelled
                        : t.po_draft;
                return (
                  <div key={String(po.id)} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chth-line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <strong>{supplierNameById.get(String(po.supplier_id)) || (lang === 'fa' ? 'سفارش خرید' : 'PO')}</strong>{' '}
                      <Badge tone={po.status === 'received' ? 'positive' : po.status === 'cancelled' ? 'danger' : 'warning'}>{statusLabel}</Badge>
                      <div style={{ fontSize: 12, opacity: 0.78 }}>
                        {lines.map((l) => `${stockNameById.get(String(l.stock_item_id)) || l.stock_item_id} × ${digits(l.quantity)}`).join(' · ')}
                      </div>
                    </div>
                    {po.status !== 'received' && po.status !== 'cancelled' && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void cafeRepo.updatePurchaseOrderStatus(String(po.id), 'received').then(() => loadAll())}
                      >
                        {t.po_receive}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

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
            <EmptyState title={lang === 'fa' ? 'هنوز میزی تعریف نشده' : 'No tables yet'} />
          ) : (
            <div className="ws-qr-grid">
              {tables.map((tb) => {
                const slug = String(tb.qr_code_slug || '').trim();
                const pathUrl = slug ? `/menu?table=${slug}` : '';
                const fullUrl = slug && typeof window !== 'undefined' ? `${window.location.origin}${pathUrl}` : pathUrl;
                return (
                  <div key={tb.id} style={{ display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong>{tb.label}</strong>
                      <Badge>{tb.zone} ({digits(tb.seats)})</Badge>
                    </div>
                    <QrCodeSvg
                      value={fullUrl}
                      displayUrl={pathUrl}
                      label={lang === 'fa' ? `کد QR میز ${tb.label}` : `QR code for table ${tb.label}`}
                      downloadable
                      downloadLabel={lang === 'fa' ? 'دانلود SVG' : 'Download SVG'}
                      downloadFilename={`table-${slug || tb.id}.svg`}
                      emptyLabel={lang === 'fa' ? 'شناسه QR ثبت نشده است' : 'Missing QR slug'}
                    />
                  </div>
                );
              })}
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
            <EmptyState title={lang === 'fa' ? 'عضوی ثبت نشده' : 'No club members yet'} />
          ) : (
            members.map((m) => (
              <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--chth-line)', flexWrap: 'wrap', gap: 8 }}>
                <span><strong>{m.name || m.phone}</strong> · <span dir="ltr">{m.phone}</span> · {m.referral_code}</span>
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
                    setMsg(formatToman(r.variance, lang));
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
                <Badge tone={Number(cc.variance) === 0 ? 'positive' : 'warning'}>{formatToman(cc.variance, lang)}</Badge>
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
            <EmptyState title={lang === 'fa' ? 'هنوز نظری ثبت نشده' : 'No reviews yet'} />
          ) : (
            reviews.map((rv) => (
              <div key={rv.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--chth-line)', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <strong>{rv.customer_name}</strong> · {'★'.repeat(Number(rv.rating || 5))}
                  <div style={{ fontSize: 12, opacity: 0.78 }}>{rv.comment}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {Number(rv.routed_to_inbox) === 1 && <Badge tone="positive">{lang === 'fa' ? 'صندوق پیام' : 'Inbox'}</Badge>}
                  {Number(rv.low_rating_alerted) === 1 && <Badge tone="danger">{lang === 'fa' ? 'هشدار' : 'Alert'}</Badge>}
                </div>
              </div>
            ))
          )}
        </Card>
      )}
    </div>
  );
}
