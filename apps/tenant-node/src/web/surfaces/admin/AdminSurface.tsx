import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Notice, Select, WorkspaceShell, type WorkspaceNavItem, formatCents, formatMoney, useLocale } from '@chth/ui';
import type { BusinessSettings, CatalogItem, CatalogItemType, Customer, ModuleId, StaffMember } from '@chth/types';
import {
  Building2, CalendarDays, Contact, Dumbbell, Package, Settings,
  ShieldCheck, ShoppingBag, TrendingUp, Users, UtensilsCrossed,
} from 'lucide-react';
import { apiJson } from '../../offline.ts';
import { AdminBrandingPanel } from '../../branding/AdminBrandingPanel.tsx';
import { BRANDING_COPY, resolveBrandingLang } from '../../branding/i18n.ts';
import { brandingRepo } from '../../branding/repo.ts';

const CafeAdminPanel = lazy(() => import('@chth/module-cafe/web/admin'));
const GymModulePanel = lazy(() => import('./modules/GymModulePanel.tsx'));
const ServiceAdminPanel = lazy(() => import('@chth/module-service/web/admin'));
const StoreAdminPanel = lazy(() => import('@chth/module-store/web/admin'));
const InventoryModulePanel = lazy(() => import('./modules/InventoryModulePanel.tsx'));
const LoyaltyModulePanel = lazy(() => import('./modules/LoyaltyModulePanel.tsx'));

type AdminTab =
  | 'accounting'
  | 'catalog'
  | 'crm'
  | 'hr'
  | 'branding'
  | 'rbac'
  | 'settings'
  | 'cafe'
  | 'gym'
  | 'book'
  | 'store';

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
  const { locale, setLocale } = useLocale();
  const lang = resolveBrandingLang(locale);
  const bt = BRANDING_COPY[lang];
  const [authed, setAuthed] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState({ token: '', businessName: '', adminPassword: '', deskPassword: '' });
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('accounting');
  const [unreadInbox, setUnreadInbox] = useState(0);

  const [reports, setReports] = useState<Record<string, any> | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [rbacUsers, setRbacUsers] = useState<Record<string, any>[]>([]);
  const [invites, setInvites] = useState<Record<string, any>[]>([]);
  const [newInviteUrl, setNewInviteUrl] = useState<string | null>(null);
  const [newItem, setNewItem] = useState<{ name: string; item_type: CatalogItemType; base_price: string }>({
    name: '',
    item_type: 'physical',
    base_price: '9.99',
  });
  const [payrollMsg, setPayrollMsg] = useState<string | null>(null);

  const loadCoreData = async () => {
    const [rep, cat, cust, stf, usersRes, invRes, unread] = await Promise.all([
      apiJson<Record<string, any>>('/api/accounting/reports').catch(() => null),
      apiJson<{ items: CatalogItem[] }>('/api/catalog').catch(() => ({ items: [] })),
      apiJson<{ data: Customer[] }>('/api/customers').catch(() => ({ data: [] })),
      apiJson<{ data: StaffMember[] }>('/api/staff').catch(() => ({ data: [] })),
      apiJson<{ data: Record<string, any>[] }>('/api/auth/users').catch(() => ({ data: [] })),
      apiJson<{ data: Record<string, any>[] }>('/api/auth/invites').catch(() => ({ data: [] })),
      brandingRepo.fetchUnreadCount().catch(() => ({ unread: 0 })),
    ]);
    if (rep) setReports(rep);
    setCatalog(cat.items ?? []);
    setCustomers(cust.data ?? []);
    setStaff(stf.data ?? []);
    setRbacUsers(usersRes.data ?? []);
    setInvites(invRes.data ?? []);
    setUnreadInbox(Number(unread?.unread || 0));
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
      <div className="ws ws-auth">
        <Card title="Set up your Business OS node" subtitle="Sign in with CHTH ID (recommended) or configure fallback passwords">
          <div style={{ display: 'grid', gap: 10, width: 340, maxWidth: '100%' }}>
            <Button variant="primary"
              type="button"
              onClick={() => {
                window.location.href = `/api/auth/chth/start?next=${encodeURIComponent(window.location.pathname)}`;
              }}
            >
              Continue with CHTH ID
            </Button>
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
              style={{ display: 'grid', gap: 10 }}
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
              <Field label="Daily Password (min 10 chars, different)">
                <Input type="password" minLength={10} required value={setup.deskPassword} onChange={(e) => setSetup((s) => ({ ...s, deskPassword: e.target.value }))} />
              </Field>
              <Button type="submit" variant="ghost">Finish Password Setup</Button>
            </form>
          </div>
        </Card>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="ws ws-auth">
        <Card title={`${settings?.business_name || 'CHTH'} Admin`} subtitle="Owner back-office, accounting, RBAC & all 4 free products">
          <div style={{ display: 'grid', gap: 12, width: 320, maxWidth: '100%' }}>
            <Button variant="primary"
              type="button"
              onClick={() => {
                window.location.href = `/api/auth/chth/start?next=${encodeURIComponent(window.location.pathname)}`;
              }}
            >
              Sign in with CHTH ID
            </Button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAuthError(null);
                void apiJson('/api/auth/login', { method: 'POST', body: JSON.stringify({ password, workspace: 'admin' }) })
                  .then(() => { setAuthed(true); void loadCoreData(); })
                  .catch((err) => setAuthError(err instanceof Error ? err.message : 'Sign-in failed'));
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              {authError && <Notice tone="danger">{authError}</Notice>}
              <Field label="Or Admin Password">
                <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Button type="submit" variant="ghost">Sign In with Password</Button>
            </form>
          </div>
        </Card>
      </div>
    );
  }

  const nav: WorkspaceNavItem<AdminTab>[] = [
    { id: 'accounting', label: 'Accounting & Ledger', icon: TrendingUp },
    { id: 'catalog', label: 'Catalog & Inventory', icon: Package },
    { id: 'crm', label: 'CRM & Loyalty', icon: Contact },
    { id: 'hr', label: 'HR & Payroll', icon: Users },
    { id: 'branding', label: bt.adminTab, icon: Building2, badge: unreadInbox },
    { id: 'cafe', label: 'Café & KDS', icon: UtensilsCrossed },
    { id: 'gym', label: 'Gym & Coaching', icon: Dumbbell },
    { id: 'book', label: 'Book & Events', icon: CalendarDays },
    { id: 'store', label: 'Store & Shipping', icon: ShoppingBag },
    { id: 'rbac', label: 'Team & Permissions', icon: ShieldCheck },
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
      topBanner={
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
          <Button size="sm" variant="secondary" onClick={() => setLocale(locale === 'fa' ? 'en' : 'fa')}>
            {locale === 'fa' ? 'EN' : 'فا'}
          </Button>
        </div>
      }
      onSignOut={() => void apiJson('/api/auth/logout', { method: 'POST' }).then(() => setAuthed(false))}
    >
      {tab === 'branding' && <AdminBrandingPanel />}
      {tab === 'accounting' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title="Double-Entry Ledger & Trial Balance" subtitle={`Net income: ${formatCents((reports?.summary?.netIncomeCents ?? 0) as number, { currency: settings?.currency, locale })}`}>
            <div style={{ display: 'grid', gap: 6 }}>
              {(reports?.trialBalance ?? []).map((acc: Record<string, any>) => (
                <div key={acc.code} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
                  <span><strong>{acc.code}</strong> · {acc.name} <Badge>{acc.account_type}</Badge></span>
                  <span>Dr {formatCents(acc.debit_cents, { currency: settings?.currency, locale })} / Cr {formatCents(acc.credit_cents, { currency: settings?.currency, locale })}</span>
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
            <Button variant="primary" type="submit">Add Catalog Item</Button>
          </form>
          {catalog.map((c) => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <span>{c.name} <Badge tone="accent">{c.item_type}</Badge></span>
              <span>{formatMoney(c.base_price, { currency: settings?.currency, locale })}</span>
            </div>
          ))}
        </Card>
      )}

      {tab === 'catalog' && (
        <div style={{ marginTop: 16 }}>
          <Suspense fallback={<Notice>Loading inventory…</Notice>}>
            <InventoryModulePanel />
          </Suspense>
        </div>
      )}

      {tab === 'crm' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title="Customer Directory (CRM)">
            {customers.map((c) => (
              <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
                <span>{c.name} · {c.phone}</span>
                <Badge tone="success">Wallet {formatCents(c.wallet_balance_cents, { currency: settings?.currency, locale })}</Badge>
              </div>
            ))}
            {customers.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>No customers recorded yet.</p>}
          </Card>
          <Suspense fallback={<Notice>Loading loyalty…</Notice>}>
            <LoyaltyModulePanel />
          </Suspense>
        </div>
      )}

      {tab === 'hr' && (
        <Card
          title="Team & Commission-Based Payroll"
          action={
            <Button variant="primary"
              size="sm"
              onClick={() =>
                void apiJson<{ total_gross_cents: number }>('/api/payroll/runs', {
                  method: 'POST',
                  body: JSON.stringify({ post_to_ledger: true }),
                }).then((r) => setPayrollMsg(`Payroll run approved: ${formatCents(r.total_gross_cents, { currency: settings?.currency, locale })}`))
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

      {tab === 'rbac' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card
            title="Team Access & Permissions (CHTH ID)"
            subtitle="Grant daily.domain.tld or admin.domain.tld access to your CHTH ID users"
            action={
              <Button variant="primary"
                size="sm"
                onClick={() =>
                  void apiJson<{ inviteUrl: string }>('/api/auth/invites', {
                    method: 'POST',
                    body: JSON.stringify({ role: 'staff', surfaces: ['public', 'daily'], permissions: ['cafe', 'gym', 'book', 'store', 'orders'] }),
                  }).then((r) => { setNewInviteUrl(r.inviteUrl); void loadCoreData(); })
                }
              >
                Create Daily Invite Link
              </Button>
            }
          >
            {newInviteUrl && (
              <div style={{ marginBottom: 12 }}>
                <Notice tone="success">Share this 1-time CHTH ID invite link with your teammate: <code>{newInviteUrl}</code></Notice>
              </div>
            )}
            {rbacUsers.map((u) => (
              <div key={u.chth_user_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--chth-line)', flexWrap: 'wrap' }}>
                <div>
                  <strong>{u.name || u.chth_user_id}</strong> {u.email ? `· ${u.email}` : ''}
                  <div style={{ fontSize: 12, opacity: 0.75 }}>Role: {u.role} · Surfaces: {u.surfaces_json}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['staff', 'manager', 'admin', 'customer'] as const).map((nextRole) => (
                    <Button
                      key={nextRole}
                      size="sm"
                      variant={u.role === nextRole ? 'primary' : 'ghost'}
                      onClick={() => {
                        const surfaces = nextRole === 'admin' ? ['public', 'daily', 'admin'] : nextRole === 'customer' ? ['public'] : ['public', 'daily'];
                        const permissions = nextRole === 'admin' ? ['*'] : nextRole === 'customer' ? [] : ['cafe', 'gym', 'book', 'store', 'orders'];
                        void apiJson(`/api/auth/users/${encodeURIComponent(u.chth_user_id)}`, {
                          method: 'PUT',
                          body: JSON.stringify({ role: nextRole, surfaces, permissions }),
                        }).then(() => loadCoreData());
                      }}
                    >
                      {nextRole}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
            {rbacUsers.length === 0 && <p style={{ opacity: 0.7, margin: 0 }}>Users who sign in with CHTH ID will appear here for permission assignment.</p>}
          </Card>
          {invites.length > 0 && (
            <Card title="Recent Invite Links" subtitle="7-day single-use CHTH ID onboarding links">
              {invites.slice(0, 8).map((inv) => (
                <div key={inv.token} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
                  <span><code>{inv.token}</code> · {inv.role}</span>
                  <Badge tone={inv.used_by ? 'success' : 'accent'}>{inv.used_by ? 'Used' : 'Pending'}</Badge>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {tab === 'settings' && settings && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title="Business Settings & Subdomains" subtitle="Public: domain.tld · Daily Team PWA: daily.domain.tld · Admin PWA: admin.domain.tld">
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
              <Button variant="primary" type="submit">Save Settings</Button>
            </form>
          </Card>
          <Card title="Free Composable Product Modules" subtitle="All 4 products are free — enable any combination for your Public & Daily apps">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {(['cafe', 'gym', 'service', 'store'] as ModuleId[]).map((m) => (
                <Badge key={m} tone="accent">{m.toUpperCase()} · Active</Badge>
              ))}
            </div>
          </Card>
        </div>
      )}

      <Suspense fallback={<Notice>Loading product module…</Notice>}>
        {tab === 'cafe' && <CafeAdminPanel />}
        {tab === 'gym' && <GymModulePanel />}
        {tab === 'book' && <ServiceAdminPanel />}
        {tab === 'store' && <StoreAdminPanel currency={settings?.currency || 'تومان'} />}
      </Suspense>
    </WorkspaceShell>
  );
}
