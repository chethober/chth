import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Badge, Button, Card, Field, FormDialog, Input, Notice, Select, WorkspaceShell,
  type WorkspaceNavItem, useLocale, useUiTranslator,
} from '@chth/ui';
import type { BusinessSettings, CatalogCategory, CatalogItem, Customer, StaffMember } from '@chth/types';
import {
  Building2, CalendarDays, Contact, Dumbbell, KeyRound, Package, Settings,
  ShieldCheck, ShoppingBag, TrendingUp, Users, UtensilsCrossed,
} from 'lucide-react';
import { startAutoSync, type OfflineScope } from '@chth/offline';
import {
  apiJson,
  bindOfflineUser,
  getOfflineScope,
  offlineCache,
  offlineOutbox,
  outboxExecutor,
  registerTenantServiceWorker,
  wipeOfflineSession,
} from '../../offline.ts';
import { OfflinePanel } from '../../components/OfflinePanel.tsx';
import { AdminBrandingPanel } from '../../branding/AdminBrandingPanel.tsx';
import { BRANDING_COPY, resolveBrandingLang } from '../../branding/i18n.ts';
import { brandingRepo } from '../../branding/repo.ts';
import { AccountingAdminSection } from './sections/AccountingAdminSection.tsx';
import { CatalogAdminSection } from './sections/CatalogAdminSection.tsx';
import { CrmAdminSection } from './sections/CrmAdminSection.tsx';
import { HrAdminSection } from './sections/HrAdminSection.tsx';
import { SettingsAdminSection } from './sections/SettingsAdminSection.tsx';

const CafeAdminPanel = lazy(() => import('@chth/module-cafe/web/admin'));
const GymAdminPanel = lazy(() => import('@chth/module-gym/web/admin'));
const ServiceAdminPanel = lazy(() => import('@chth/module-service/web/admin'));
const StoreAdminPanel = lazy(() => import('@chth/module-store/web/admin'));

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

function parseList(raw: unknown): string[] {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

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
  const { locale } = useLocale();
  const tr = useUiTranslator();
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
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [rbacUsers, setRbacUsers] = useState<Record<string, any>[]>([]);
  const [invites, setInvites] = useState<Record<string, any>[]>([]);
  const [inviteRole, setInviteRole] = useState<'staff' | 'manager' | 'admin'>('staff');
  const [newInviteUrl, setNewInviteUrl] = useState<string | null>(null);
  const [pinUser, setPinUser] = useState<Record<string, any> | null>(null);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [offlineScope, setOfflineScope] = useState<OfflineScope>(() => getOfflineScope());
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);

  const loadReports = async (from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const url = qs.toString() ? `/api/accounting/reports?${qs.toString()}` : '/api/accounting/reports';
    const rep = await apiJson<Record<string, any>>(url).catch(() => null);
    if (rep) setReports(rep);
  };

  const loadCoreData = async (scopeOverride?: OfflineScope) => {
    const scope = scopeOverride ?? offlineScope;
    try {
      const [rep, cat, cust, stf, usersRes, invRes, unread] = await Promise.all([
        apiJson<Record<string, any>>('/api/accounting/reports'),
        apiJson<{ categories: CatalogCategory[]; items: CatalogItem[] }>('/api/catalog'),
        apiJson<{ data: Customer[] }>('/api/customers').catch(() => ({ data: [] })),
        apiJson<{ data: StaffMember[] }>('/api/staff').catch(() => ({ data: [] })),
        apiJson<{ data: Record<string, any>[] }>('/api/auth/users').catch(() => ({ data: [] })),
        apiJson<{ data: Record<string, any>[] }>('/api/auth/invites').catch(() => ({ data: [] })),
        brandingRepo.fetchUnreadCount().catch(() => ({ unread: 0 })),
      ]);
      if (rep) setReports(rep);
      setCategories(cat.categories ?? []);
      setCatalog(cat.items ?? []);
      setCustomers(cust.data ?? []);
      setStaff(stf.data ?? []);
      setRbacUsers(usersRes.data ?? []);
      setInvites(invRes.data ?? []);
      setUnreadInbox(Number(unread?.unread || 0));
      await Promise.all([
        offlineCache.set(scope, 'core.accounting.reports', rep).catch(() => {}),
        offlineCache.set(scope, 'core.catalog', { categories: cat.categories ?? [], items: cat.items ?? [] }).catch(() => {}),
        offlineCache.set(scope, 'core.customers', cust.data ?? []).catch(() => {}),
        offlineCache.set(scope, 'core.staff', stf.data ?? []).catch(() => {}),
      ]);
    } catch {
      const [repHit, catHit, custHit, stfHit] = await Promise.all([
        offlineCache.get<Record<string, any>>(scope, 'core.accounting.reports').catch(() => null),
        offlineCache.get<{ categories: CatalogCategory[]; items: CatalogItem[] }>(scope, 'core.catalog').catch(() => null),
        offlineCache.get<Customer[]>(scope, 'core.customers').catch(() => null),
        offlineCache.get<StaffMember[]>(scope, 'core.staff').catch(() => null),
      ]);
      if (repHit) setReports(repHit.record.value);
      if (catHit) {
        setCategories(catHit.record.value.categories ?? []);
        setCatalog(catHit.record.value.items ?? []);
      }
      if (custHit) setCustomers(custHit.record.value ?? []);
      if (stfHit) setStaff(stfHit.record.value ?? []);
    }
    const q = await offlineOutbox.list(scope).catch(() => []);
    setQueuedCount(q.length);
  };

  useEffect(() => {
    const hashToken = new URLSearchParams(window.location.hash.slice(1)).get('setup');
    if (hashToken) {
      setSetup((s) => ({ ...s, token: hashToken }));
      window.history.replaceState({}, '', window.location.pathname + window.location.search);
    }
    void apiJson<{ authenticated: boolean; actorId?: string | null; setupRequired: boolean }>('/api/auth/session')
      .then(async (s) => {
        setAuthed(s.authenticated);
        setSetupRequired(s.setupRequired);
        if (s.authenticated) {
          const bound = await bindOfflineUser(s.actorId || 'admin', 'default', { rememberDevice: true });
          setOfflineScope(bound.scope);
          await loadCoreData(bound.scope);
        }
      })
      .catch(() => {});

    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!authed) return;
    const stopSync = startAutoSync(offlineOutbox, outboxExecutor, offlineScope);
    const unsub = offlineOutbox.subscribe(() => {
      void offlineOutbox.list(offlineScope).then((q) => setQueuedCount(q.length)).catch(() => {});
    });
    const stopSw = registerTenantServiceWorker(
      () => setSwUpdateAvailable(true),
      () => {
        void offlineOutbox.flush(outboxExecutor, offlineScope).then((r) => {
          if (r.synced.length > 0) void loadCoreData(offlineScope);
        });
      },
    );
    return () => {
      stopSync();
      unsub();
      stopSw();
    };
  }, [authed, offlineScope.origin, offlineScope.tenantId, offlineScope.userId]);

  if (!authed && setupRequired) {
    return (
      <div className="ws ws-auth">
        <div className="ws-auth-card">
          <div>
            <h1>{tr('Set up your business workspace')}</h1>
            <p>{tr('Sign in with CHTH ID (recommended) or configure fallback passwords')}</p>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            <Button
              variant="primary"
              size="lg"
              type="button"
              onClick={() => {
                window.location.href = `/api/auth/chth/start?next=${encodeURIComponent(window.location.pathname)}`;
              }}
            >
              {tr('Continue with CHTH ID')}
            </Button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAuthError(null);
                void apiJson<{ actorId?: string }>('/api/auth/setup', { method: 'POST', body: JSON.stringify(setup) })
                  .then(async (res) => {
                    const bound = await bindOfflineUser(res.actorId || 'admin', 'default', { rememberDevice: true });
                    setOfflineScope(bound.scope);
                    setSetupRequired(false);
                    setAuthed(true);
                    await loadCoreData(bound.scope);
                  })
                  .catch((err) => setAuthError(err instanceof Error ? err.message : tr('Setup failed')));
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              {authError && <Notice tone="danger">{authError}</Notice>}
              <Field label={tr('Setup token (if required)')}>
                <Input autoComplete="off" value={setup.token} onChange={(e) => setSetup((s) => ({ ...s, token: e.target.value }))} />
              </Field>
              <Field label={tr('Business name')}>
                <Input autoComplete="organization" value={setup.businessName} onChange={(e) => setSetup((s) => ({ ...s, businessName: e.target.value }))} />
              </Field>
              <Field label={tr('Admin password (min 10 chars)')}>
                <Input type="password" autoComplete="new-password" minLength={10} required value={setup.adminPassword} onChange={(e) => setSetup((s) => ({ ...s, adminPassword: e.target.value }))} />
              </Field>
              <Field label={tr('Daily password (min 10 chars, different)')}>
                <Input type="password" autoComplete="new-password" minLength={10} required value={setup.deskPassword} onChange={(e) => setSetup((s) => ({ ...s, deskPassword: e.target.value }))} />
              </Field>
              <Button type="submit" variant="ghost">{tr('Finish password setup')}</Button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="ws ws-auth">
        <div className="ws-auth-card">
          <div>
            <h1>{tr('{name} · Admin', { name: settings?.business_name || tr('CHTH Business') })}</h1>
            <p>{tr('Owner back-office, accounting, team permissions & modules')}</p>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            <Button
              variant="primary"
              size="lg"
              type="button"
              onClick={() => {
                window.location.href = `/api/auth/chth/start?next=${encodeURIComponent(window.location.pathname)}`;
              }}
            >
              {tr('Sign in with CHTH ID')}
            </Button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAuthError(null);
                void apiJson<{ actorId?: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ password, workspace: 'admin' }) })
                  .then(async (res) => {
                    const bound = await bindOfflineUser(res.actorId || 'admin', 'default', { rememberDevice: true });
                    setOfflineScope(bound.scope);
                    setAuthed(true);
                    await loadCoreData(bound.scope);
                  })
                  .catch((err) => setAuthError(err instanceof Error ? err.message : tr('Sign-in failed')));
              }}
              style={{ display: 'grid', gap: 10 }}
            >
              {authError && <Notice tone="danger">{authError}</Notice>}
              <Field label={tr('Or admin password')}>
                <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Button type="submit" variant="ghost">{tr('Sign in with password')}</Button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const nav: WorkspaceNavItem<AdminTab>[] = [
    { id: 'accounting', label: tr('Accounting & Ledger'), icon: TrendingUp },
    { id: 'catalog', label: tr('Catalog & Inventory'), icon: Package },
    { id: 'crm', label: tr('CRM & Loyalty'), icon: Contact },
    { id: 'hr', label: tr('HR & Payroll'), icon: Users },
    { id: 'branding', label: bt.adminTab, icon: Building2, badge: unreadInbox },
    { id: 'cafe', label: tr('Café & KDS'), icon: UtensilsCrossed },
    { id: 'gym', label: tr('Gym & Coaching'), icon: Dumbbell },
    { id: 'book', label: tr('Book & Events'), icon: CalendarDays },
    { id: 'store', label: tr('Store & Shipping'), icon: ShoppingBag },
    { id: 'rbac', label: tr('Team & Permissions'), icon: ShieldCheck },
    { id: 'settings', label: tr('Settings'), icon: Settings },
  ];

  const displayName = settings?.business_name && settings.business_name !== 'CHTH Business'
    ? settings.business_name
    : tr('CHTH Admin');

  return (
    <WorkspaceShell
      kind="Admin"
      businessName={displayName}
      logoUrl={settings?.logo_url}
      nav={nav}
      active={tab}
      onNavigate={setTab}
      theme={theme}
      onToggleTheme={onToggleTheme}
      offline={offline}
      queuedChanges={queuedCount}
      topBanner={
        <OfflinePanel
          scope={offlineScope}
          swUpdateAvailable={swUpdateAvailable}
          onSynced={() => void loadCoreData(offlineScope)}
        />
      }
      showB2BAdSlot
      onSignOut={() =>
        void (async () => {
          await wipeOfflineSession();
          await apiJson('/api/auth/logout', { method: 'POST' }).catch(() => {});
          setAuthed(false);
        })()
      }
    >
      {tab === 'branding' && <AdminBrandingPanel />}
      {tab === 'accounting' && (
        <AccountingAdminSection
          currency={settings?.currency}
          reports={reports}
          onReloadReports={loadReports}
        />
      )}

      {tab === 'catalog' && (
        <CatalogAdminSection
          currency={settings?.currency}
          categories={categories}
          items={catalog}
          onReload={loadCoreData}
        />
      )}

      {tab === 'crm' && (
        <CrmAdminSection
          currency={settings?.currency}
          customers={customers}
          onReload={loadCoreData}
        />
      )}

      {tab === 'hr' && (
        <HrAdminSection
          currency={settings?.currency}
          staff={staff}
          onReload={loadCoreData}
        />
      )}

      {tab === 'rbac' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card
            title={tr('Team Access & Permissions (CHTH ID)')}
            subtitle={tr('Grant Daily or Admin access to your CHTH ID users')}
            action={
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Select
                  aria-label={tr('Invite role')}
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'staff' | 'manager' | 'admin')}
                >
                  <option value="staff">{tr('Role: staff')}</option>
                  <option value="manager">{tr('Role: manager')}</option>
                  <option value="admin">{tr('Role: admin')}</option>
                </Select>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const surfaces = inviteRole === 'admin' ? ['public', 'daily', 'admin'] : ['public', 'daily'];
                    const permissions = inviteRole === 'admin' ? ['*'] : ['cafe', 'gym', 'service', 'store', 'orders'];
                    void apiJson<{ inviteUrl: string }>('/api/auth/invites', {
                      method: 'POST',
                      body: JSON.stringify({ role: inviteRole, surfaces, permissions }),
                    }).then((r) => { setNewInviteUrl(r.inviteUrl); void loadCoreData(); });
                  }}
                >
                  {tr('Create invite link')}
                </Button>
              </div>
            }
          >
            {newInviteUrl && (
              <div style={{ marginBottom: 12 }}>
                <Notice tone="success">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>
                      {tr('Share this one-time CHTH ID invite link with your teammate:')}{' '}
                      <code dir="ltr">{newInviteUrl}</code>
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void navigator.clipboard?.writeText(newInviteUrl)}
                    >
                      {tr('Copy link')}
                    </Button>
                  </div>
                </Notice>
              </div>
            )}
            <div style={{ display: 'grid', gap: 10 }}>
              {rbacUsers.map((u) => {
                const surfacesLabel = parseList(u.surfaces_json).map((s) => tr(`Surface: ${s}`)).join('، ') || tr('None');
                return (
                  <div key={u.chth_user_id} className="ws-row-card">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong>{u.name || u.chth_user_id}</strong>
                        {u.email ? <span dir="ltr">· {u.email}</span> : null}
                        {Boolean(u.pin_set) && <Badge tone="success">{tr('PIN set')}</Badge>}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ws-muted)' }}>
                        {tr('Role: {role} · Surfaces: {surfaces}', { role: tr(`Role: ${u.role}`), surfaces: surfacesLabel })}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<KeyRound width={14} height={14} aria-hidden="true" />}
                        onClick={() => { setPinUser(u); setPinValue(''); setPinError(null); }}
                      >
                        {tr('Set PIN')}
                      </Button>
                      {(['staff', 'manager', 'admin', 'customer'] as const).map((nextRole) => (
                        <Button
                          key={nextRole}
                          size="sm"
                          aria-pressed={u.role === nextRole}
                          variant={u.role === nextRole ? 'primary' : 'ghost'}
                          onClick={() => {
                            const surfaces = nextRole === 'admin' ? ['public', 'daily', 'admin'] : nextRole === 'customer' ? ['public'] : ['public', 'daily'];
                            const permissions = nextRole === 'admin' ? ['*'] : nextRole === 'customer' ? [] : ['cafe', 'gym', 'service', 'store', 'orders'];
                            void apiJson(`/api/auth/users/${encodeURIComponent(u.chth_user_id)}`, {
                              method: 'PUT',
                              body: JSON.stringify({ role: nextRole, surfaces, permissions }),
                            }).then(() => loadCoreData());
                          }}
                        >
                          {tr(`Role: ${nextRole}`)}
                        </Button>
                      ))}
                    </div>
                  </div>
                );
              })}
              {rbacUsers.length === 0 && (
                <p style={{ opacity: 0.75, margin: 0 }}>{tr('Users who sign in with CHTH ID will appear here for permission assignment.')}</p>
              )}
            </div>
          </Card>
          {invites.length > 0 && (
            <Card title={tr('Recent invite links')} subtitle={tr('7-day single-use CHTH ID onboarding links')}>
              <div style={{ display: 'grid', gap: 8 }}>
                {invites.slice(0, 8).map((inv) => (
                  <div key={inv.token} className="ws-row-card" style={{ fontSize: 13 }}>
                    <span><code dir="ltr">{inv.token}</code> · {tr(`Role: ${inv.role}`)}</span>
                    <Badge tone={inv.used_by ? 'success' : 'accent'}>{inv.used_by ? tr('Used') : tr('Pending')}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <FormDialog
            open={Boolean(pinUser)}
            onClose={() => setPinUser(null)}
            title={`${pinUser?.name || pinUser?.chth_user_id || ''} · ${tr('Set PIN')}`}
            submitLabel={tr('Save')}
            onSubmit={(e) => {
              e.preventDefault();
              if (!pinUser) return;
              if (!/^\d{4,8}$/.test(pinValue.trim())) {
                setPinError(tr('PIN (4-8 digits)'));
                return;
              }
              setPinError(null);
              void apiJson(`/api/auth/users/${encodeURIComponent(pinUser.chth_user_id)}`, {
                method: 'PUT',
                body: JSON.stringify({
                  role: pinUser.role,
                  surfaces: parseList(pinUser.surfaces_json),
                  permissions: parseList(pinUser.permissions_json),
                  staff_pin: pinValue.trim(),
                }),
              })
                .then(() => { setPinUser(null); return loadCoreData(); })
                .catch((err) => setPinError(err instanceof Error ? err.message : tr('Could not save changes.')));
            }}
          >
            {pinError && <Notice tone="danger">{pinError}</Notice>}
            <Field label={tr('PIN (4-8 digits)')}>
              <Input dir="ltr" inputMode="numeric" pattern="\d{4,8}" value={pinValue} onChange={(e) => setPinValue(e.target.value)} required />
            </Field>
          </FormDialog>
        </div>
      )}

      {tab === 'settings' && settings && (
        <SettingsAdminSection settings={settings} onSettingsChange={onSettingsChange} />
      )}

      <Suspense fallback={<Notice>{tr('Loading product module…')}</Notice>}>
        {tab === 'cafe' && <CafeAdminPanel />}
        {tab === 'gym' && <GymAdminPanel />}
        {tab === 'book' && <ServiceAdminPanel />}
        {tab === 'store' && <StoreAdminPanel currency={settings?.currency || 'IRT'} />}
      </Suspense>
    </WorkspaceShell>
  );
}
