import React, { Suspense, lazy, useEffect, useState } from 'react';
import { LicenseExpiryBanner, ModuleGate, useLicense } from '@chth/auth-sdk/react';
import { Badge, Button, Card, Field, Input, Notice, Select, WorkspaceShell, type WorkspaceNavItem } from '@chth/ui';
import type { BusinessSettings, CatalogItem, CatalogItemType, Customer, StaffMember } from '@chth/types';
import {
  Award, Boxes, CalendarDays, Contact, Dumbbell, Package, Settings,
  ShoppingBag, TrendingUp, Users, UtensilsCrossed,
} from 'lucide-react';
import { apiJson } from '../../offline.ts';

const CafeMenuModulePanel = lazy(() => import('./modules/CafeMenuModulePanel.tsx'));
const GymModulePanel = lazy(() => import('./modules/GymModulePanel.tsx'));
const BookingModulePanel = lazy(() => import('./modules/BookingModulePanel.tsx'));
const StorefrontModulePanel = lazy(() => import('./modules/StorefrontModulePanel.tsx'));
const InventoryModulePanel = lazy(() => import('./modules/InventoryModulePanel.tsx'));
const LoyaltyModulePanel = lazy(() => import('./modules/LoyaltyModulePanel.tsx'));

type AdminTab =
  | 'accounting'
  | 'catalog'
  | 'crm'
  | 'hr'
  | 'settings'
  | 'cafe-menu'
  | 'gym'
  | 'booking'
  | 'storefront'
  | 'inventory'
  | 'loyalty';

export default function AdminSurface({
  settings,
  onSettingsChange,
  theme,
  onToggleTheme,
}: {
  settings: BusinessSettings | null;
  onSettingsChange: (s: BusinessSettings) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  const { hasModule } = useLicense();
  const [authed, setAuthed] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState({ token: '', businessName: '', adminPassword: '', deskPassword: '' });
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('accounting');

  const [reports, setReports] = useState<Record<string, any> | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [newItem, setNewItem] = useState<{ name: string; item_type: CatalogItemType; base_price: string }>({
    name: '',
    item_type: 'physical',
    base_price: '9.99',
  });
  const [payrollMsg, setPayrollMsg] = useState<string | null>(null);

  const loadCoreData = async () => {
    const [rep, cat, cust, stf] = await Promise.all([
      apiJson<Record<string, any>>('/api/accounting/reports').catch(() => null),
      apiJson<{ items: CatalogItem[] }>('/api/catalog').catch(() => ({ items: [] })),
      apiJson<{ data: Customer[] }>('/api/customers').catch(() => ({ data: [] })),
      apiJson<{ data: StaffMember[] }>('/api/staff').catch(() => ({ data: [] })),
    ]);
    if (rep) setReports(rep);
    setCatalog(cat.items ?? []);
    setCustomers(cust.data ?? []);
    setStaff(stf.data ?? []);
  };

  useEffect(() => {
    const hashToken = new URLSearchParams(window.location.hash.slice(1)).get('setup');
    if (hashToken) {
      setSetup((s) => ({ ...s, token: hashToken }));
      window.history.replaceState({}, '', window.location.pathname + window.location.search);
    }
    void apiJson<{ authenticated: boolean; setupRequired: boolean }>('/api/auth/session')
      .then((s) => {
        setAuthed(s.authenticated);
        setSetupRequired(s.setupRequired);
        if (s.authenticated) void loadCoreData();
      })
      .catch(() => {});
  }, []);

  if (!authed && setupRequired) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <Card title="Set up your Business OS node" subtitle="Choose Owner Admin & Staff Desk passwords">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAuthError(null);
              void apiJson('/api/auth/setup', { method: 'POST', body: JSON.stringify(setup) })
                .then(() => {
                  setSetupRequired(false);
                  setAuthed(true);
                  void loadCoreData();
                })
                .catch((err) => setAuthError(err instanceof Error ? err.message : 'Setup failed'));
            }}
            style={{ display: 'grid', gap: 10, width: 340 }}
          >
            {authError && <Notice tone="danger">{authError}</Notice>}
            <Field label="Setup Token (if required)">
              <Input value={setup.token} onChange={(e) => setSetup((s) => ({ ...s, token: e.target.value }))} />
            </Field>
            <Field label="Business Name">
              <Input value={setup.businessName} onChange={(e) => setSetup((s) => ({ ...s, businessName: e.target.value }))} />
            </Field>
            <Field label="Admin Password (min 10 chars)">
              <Input type="password" minLength={10} required value={setup.adminPassword} onChange={(e) => setSetup((s) => ({ ...s, adminPassword: e.target.value }))} />
            </Field>
            <Field label="Desk Password (min 10 chars, different)">
              <Input type="password" minLength={10} required value={setup.deskPassword} onChange={(e) => setSetup((s) => ({ ...s, deskPassword: e.target.value }))} />
            </Field>
            <Button type="submit">Finish Setup</Button>
          </form>
        </Card>
      </div>
    );
  }

  if (!authed) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <Card title={`${settings?.business_name || 'CHTH'} Admin`} subtitle="Back-office, accounting, catalog & licensed modules">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAuthError(null);
              void apiJson('/api/auth/login', { method: 'POST', body: JSON.stringify({ password, workspace: 'admin' }) })
                .then(() => { setAuthed(true); void loadCoreData(); })
                .catch((err) => setAuthError(err instanceof Error ? err.message : 'Sign-in failed'));
            }}
            style={{ display: 'grid', gap: 10, width: 320 }}
          >
            {authError && <Notice tone="danger">{authError}</Notice>}
            <Field label="Admin Password">
              <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button type="submit">Sign In</Button>
          </form>
        </Card>
      </div>
    );
  }

  const nav: WorkspaceNavItem<AdminTab>[] = [
    { id: 'accounting', label: 'Accounting & Ledger', icon: TrendingUp },
    { id: 'catalog', label: 'Universal Catalog', icon: Package },
    { id: 'crm', label: 'CRM & Customers', icon: Contact },
    { id: 'hr', label: 'HR & Payroll', icon: Users },
    ...(hasModule('cafe-menu') ? [{ id: 'cafe-menu' as const, label: 'Café Menu & KDS', icon: UtensilsCrossed }] : []),
    ...(hasModule('gym') ? [{ id: 'gym' as const, label: 'Gym & Coaching', icon: Dumbbell }] : []),
    ...(hasModule('booking') ? [{ id: 'booking' as const, label: 'Bookings', icon: CalendarDays }] : []),
    ...(hasModule('storefront') ? [{ id: 'storefront' as const, label: 'Storefront', icon: ShoppingBag }] : []),
    ...(hasModule('inventory') ? [{ id: 'inventory' as const, label: 'Inventory & BOM', icon: Boxes }] : []),
    ...(hasModule('loyalty') ? [{ id: 'loyalty' as const, label: 'Loyalty & Wallet', icon: Award }] : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <WorkspaceShell
      kind="Admin"
      businessName={settings?.business_name || 'CHTH Admin'}
      logoUrl={settings?.logo_url}
      nav={nav}
      active={tab}
      onNavigate={setTab}
      theme={theme}
      onToggleTheme={onToggleTheme}
      showB2BAdSlot
      topBanner={<LicenseExpiryBanner />}
      onSignOut={() => void apiJson('/api/auth/logout', { method: 'POST' }).then(() => setAuthed(false))}
    >
      {tab === 'accounting' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title="Double-Entry Ledger & Trial Balance" subtitle={`Net income: $${(((reports?.summary?.netIncomeCents ?? 0) as number) / 100).toFixed(2)}`}>
            <div style={{ display: 'grid', gap: 6 }}>
              {(reports?.trialBalance ?? []).map((acc: Record<string, any>) => (
                <div key={acc.code} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
                  <span><strong>{acc.code}</strong> · {acc.name} <Badge>{acc.account_type}</Badge></span>
                  <span>Dr {(acc.debit_cents / 100).toFixed(2)} / Cr {(acc.credit_cents / 100).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'catalog' && (
        <Card title="Universal Catalog" subtitle="Supports physical goods, menu items, services, and bookable time slots">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apiJson('/api/catalog/categories', { method: 'POST', body: JSON.stringify({ id: 'cat_default', name: 'General' }) })
                .catch(() => {})
                .finally(() => {
                  void apiJson('/api/catalog/items', {
                    method: 'POST',
                    body: JSON.stringify({ category_id: 'cat_default', name: newItem.name, item_type: newItem.item_type, base_price: Number(newItem.base_price) }),
                  }).then(() => { setNewItem((n) => ({ ...n, name: '' })); void loadCoreData(); });
                });
            }}
            style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'end' }}
          >
            <Field label="Item Name"><Input value={newItem.name} onChange={(e) => setNewItem((n) => ({ ...n, name: e.target.value }))} required /></Field>
            <Field label="Type">
              <Select value={newItem.item_type} onChange={(e) => setNewItem((n) => ({ ...n, item_type: e.target.value as CatalogItemType }))}>
                <option value="physical">physical</option>
                <option value="menu_item">menu_item</option>
                <option value="service">service</option>
                <option value="bookable">bookable</option>
              </Select>
            </Field>
            <Field label="Price"><Input type="number" step="0.01" value={newItem.base_price} onChange={(e) => setNewItem((n) => ({ ...n, base_price: e.target.value }))} /></Field>
            <Button type="submit">Add Catalog Item</Button>
          </form>
          {catalog.map((c) => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <span>{c.name} <Badge tone="accent">{c.item_type}</Badge></span>
              <span>{c.base_price.toFixed(2)}</span>
            </div>
          ))}
        </Card>
      )}

      {tab === 'crm' && (
        <Card title="Customer Directory (CRM)">
          {customers.map((c) => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <span>{c.name} · {c.phone}</span>
              <Badge tone="success">Wallet ${(c.wallet_balance_cents / 100).toFixed(2)}</Badge>
            </div>
          ))}
          {customers.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No customers recorded yet.</p>}
        </Card>
      )}

      {tab === 'hr' && (
        <Card
          title="Team & Commission-Based Payroll"
          action={
            <Button
              size="sm"
              onClick={() =>
                void apiJson<{ total_gross_cents: number }>('/api/payroll/runs', {
                  method: 'POST',
                  body: JSON.stringify({ post_to_ledger: true }),
                }).then((r) => setPayrollMsg(`Payroll run approved: $${(r.total_gross_cents / 100).toFixed(2)}`))
              }
            >
              Run Commission Payroll
            </Button>
          }
        >
          {payrollMsg && <div style={{ marginBottom: 10 }}><Notice tone="success">{payrollMsg}</Notice></div>}
          {staff.map((s) => (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <span>{s.name} ({s.role})</span>
              <Badge>{s.commission_type} {s.commission_rate}</Badge>
            </div>
          ))}
        </Card>
      )}

      {tab === 'settings' && settings && (
        <Card title="Business Settings">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void apiJson('/api/settings', { method: 'PUT', body: JSON.stringify({ business_name: settings.business_name, tagline: settings.tagline }) });
            }}
            style={{ display: 'grid', gap: 10, maxWidth: 420 }}
          >
            <Field label="Business Name">
              <Input value={settings.business_name} onChange={(e) => onSettingsChange({ ...settings, business_name: e.target.value })} />
            </Field>
            <Field label="Tagline">
              <Input value={settings.tagline} onChange={(e) => onSettingsChange({ ...settings, tagline: e.target.value })} />
            </Field>
            <Button type="submit">Save Settings</Button>
          </form>
        </Card>
      )}

      <Suspense fallback={<Notice>Loading module…</Notice>}>
        {tab === 'cafe-menu' && <ModuleGate module="cafe-menu"><CafeMenuModulePanel /></ModuleGate>}
        {tab === 'gym' && <ModuleGate module="gym"><GymModulePanel /></ModuleGate>}
        {tab === 'booking' && <ModuleGate module="booking"><BookingModulePanel /></ModuleGate>}
        {tab === 'storefront' && <ModuleGate module="storefront"><StorefrontModulePanel /></ModuleGate>}
        {tab === 'inventory' && <ModuleGate module="inventory"><InventoryModulePanel /></ModuleGate>}
        {tab === 'loyalty' && <ModuleGate module="loyalty"><LoyaltyModulePanel /></ModuleGate>}
      </Suspense>
    </WorkspaceShell>
  );
}
