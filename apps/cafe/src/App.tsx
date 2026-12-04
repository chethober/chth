import React, { useState, useEffect, useLayoutEffect } from 'react';
import { setTheme as setShellTheme } from './chth-kit/shell.js';
import { flushSync } from 'react-dom';
import {
  Settings,
  Clock,
  TrendingUp,
  UtensilsCrossed,
  Lock,
  CheckSquare,
  Sun,
  Moon,
  Boxes,
  ShoppingBag,
  Plus,
  Users,
  Contact,
  CalendarDays,
  ChefHat,
  BadgePercent
} from 'lucide-react';
import { store } from './db/store';
import { api } from './services/api';
import { applyAppearance } from './utils/appearance';
import { applyFavicon, brandTitle, workspaceTitle } from './utils/branding';
import { PublicMenu } from './components/PublicMenu';
import { PublicMenuSplash } from './components/PublicMenuSplash';
import { SettingsPanel } from './components/SettingsPanel';
import { TimeTracker } from './components/TimeTracker';
import { FinancialTracker } from './components/FinancialTracker';
import { MenuAdmin } from './components/MenuAdmin';
import { TaskManager } from './components/TaskManager';
import { PanelManager, PanelSection } from './components/PanelManager';
import { StockManagement } from './components/StockManagement';
import { CustomerClub } from './components/CustomerClub';
import { EventManager } from './components/EventManager';
import { KitchenDisplay } from './components/KitchenDisplay';
import { Promotions } from './components/Promotions';
import { PickerComponentShowcase } from './components/PickerComponentShowcase';
import { Button, Field, Input, LanguageSelect, Notice, NavItem, WorkspaceShell } from './ui';
import { currentWorkspace, workspaceHome } from './utils/workspace';
import { applyDocumentLocale, detectLocale, getLocale, loadStaffStrings, setLocale, tr, useLocale, useStrings, useT } from './i18n';

// The admin and panel pick their language once, before their first render.
let workspaceLocaleChosen = false;
function chooseWorkspaceLocale() {
  if (workspaceLocaleChosen || typeof window === 'undefined') return;
  workspaceLocaleChosen = true;
  setLocale(detectLocale(), new URLSearchParams(window.location.search).has('lang'));
  // Before the first render, so controls that measure themselves see the final direction.
  applyDocumentLocale(getLocale());
}

type AdminTab = 'financials' | 'customers' | 'events' | 'tasks' | 'menu_admin' | 'promotions' | 'stock' | 'staff' | 'settings';
const ADMIN_TABS: AdminTab[] = ['financials', 'customers', 'events', 'tasks', 'menu_admin', 'promotions', 'stock', 'staff', 'settings'];
const PANEL_SECTIONS: PanelSection[] = ['orders', 'kitchen', 'pos', 'customers', 'events', 'tasks', 'shifts'];

function usePersistentState<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved && (allowed as readonly string[]).includes(saved)) return saved as T;
    } catch { /* storage unavailable */ }
    return fallback;
  });
  useEffect(() => { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } }, [key, value]);
  return [value, setValue] as const;
}

// Remembers that this device was signed in, so the workspace still opens without a connection.
// The server checks the session on every request; this only decides which screen to show offline.
const SIGNED_IN_KEY = 'chth_workspace_signed_in';
function rememberSignIn(signedIn: boolean) {
  try { if (signedIn) localStorage.setItem(SIGNED_IN_KEY, '1'); else localStorage.removeItem(SIGNED_IN_KEY); } catch { /* storage unavailable */ }
}
function wasSignedIn() {
  try { return localStorage.getItem(SIGNED_IN_KEY) === '1'; } catch { return false; }
}

export const App: React.FC = () => {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const componentScreen = params.get('components') === 'pickers';
  // Each SPA is selected by its subdomain, or by its path on hosts with CAFE_WORKSPACE_PATHS.
  const workspace = currentWorkspace();
  const isAdminView = workspace === 'admin';
  const isPanelView = workspace === 'panel';
  const isWorkspace = isAdminView || isPanelView;
  if (isWorkspace) chooseWorkspaceLocale();
  // Every screen re-renders in the new language, and once the staff strings arrive.
  const locale = useLocale();
  useStrings();
  useEffect(() => { if (isWorkspace) void loadStaffStrings(); }, [isWorkspace]);
  useLayoutEffect(() => { if (isWorkspace) applyDocumentLocale(locale); }, [isWorkspace, locale]);

  const [adminTab, setAdminTab] = usePersistentState<AdminTab>('chth_admin_last_tab', ADMIN_TABS, 'financials');
  const [panelSection, setPanelSection] = usePersistentState<PanelSection>('chth_panel_last_tab', PANEL_SECTIONS, 'orders');
  const [firstVisitSplashSeen, setFirstVisitSplashSeen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try { return localStorage.getItem('chth_public_menu_seen') === '1'; } catch { return true; }
  });
  const [splashReady, setSplashReady] = useState(false);

  // Theme (Light/Dark mode) state
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('chth_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch { /* storage unavailable */ }
    return 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('dark', theme === 'dark');
    // Browser chrome and the status bar follow the page paper, not the OS scheme, because the theme is chosen in-app.
    const paper = getComputedStyle(root).getPropertyValue('--menu-paper').trim();
    if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper);
    root.setAttribute('data-theme', theme);
    try { localStorage.setItem('chth_theme', theme); } catch { /* storage unavailable */ }
  }, [theme]);

  // The shared CHTH shell switches the theme (spreading out from the button) and tells us.
  useEffect(() => {
    const onTheme = (e: Event) => {
      const next = (e as CustomEvent<{ theme: 'dark' | 'light' }>).detail.theme;
      flushSync(() => setTheme(next));
    };
    window.addEventListener('chth:theme', onTheme);
    return () => window.removeEventListener('chth:theme', onTheme);
  }, []);
  const toggleTheme = (button: HTMLElement) => setShellTheme(theme === 'dark' ? 'light' : 'dark', button);

  const [, setStateVersion] = useState(0);
  const refresh = () => setStateVersion((v) => v + 1);

  // Admin authentication state
  const [isAdminAuthed, setIsAdminAuthed] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  // A fresh deployment has no passwords yet; the owner chooses them with the setup code it was deployed with.
  const [setupRequired, setSetupRequired] = useState(false);
  useEffect(() => {
    const checkSession = () => fetch('/api/auth/session').then(
      res => res.json().then(data => {
        const session = data as { authenticated?: boolean; setupRequired?: boolean };
        const signedIn = session.authenticated === true;
        setIsAdminAuthed(signedIn); rememberSignIn(signedIn); setSetupRequired(session.setupRequired === true);
      }).catch(() => {}),
      () => { if (wasSignedIn()) setIsAdminAuthed(true); }
    );
    void checkSession().finally(() => setAuthLoading(false));
    // Hidden tabs stop polling and catch up as soon as they are shown again.
    const poll = () => { if (document.visibilityState === 'visible') { void store.syncFromAPI(); void checkSession(); } };
    const timer = window.setInterval(poll, 15000);
    document.addEventListener('visibilitychange', poll);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, []);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  // The deploy link carries the setup code in the fragment, which never reaches the server or its logs.
  const [setupForm, setSetupForm] = useState(() => {
    const token = typeof window !== 'undefined' ? new URLSearchParams(window.location.hash.slice(1)).get('setup') || '' : '';
    if (token) window.history.replaceState({}, '', window.location.pathname + window.location.search);
    return { token, cafeName: '', adminPassword: '', panelPassword: '' };
  });

  useEffect(() => {
    const unsubscribe = store.subscribe(refresh);
    return () => { unsubscribe(); };
  }, []);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault(); setAuthLoading(true); setAuthError(null);
    try {
      const result = await api<{ success?: boolean }>('/api/auth/login', { password: passwordInput });
      if (result.success !== true) throw new Error(tr('The sign-in response was invalid. Check the café API.'));
      setIsAdminAuthed(true); rememberSignIn(true); setPasswordInput(''); await store.syncFromAPI();
    } catch (error) { setAuthError(error instanceof Error ? error.message : tr('Sign-in failed.')); }
    finally { setAuthLoading(false); }
  };
  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault(); setAuthLoading(true); setAuthError(null);
    try {
      const result = await api<{ success?: boolean }>('/api/auth/setup', setupForm);
      if (result.success !== true) throw new Error(tr('The setup response was invalid. Check the café API.'));
      setSetupRequired(false); setIsAdminAuthed(true); rememberSignIn(true);
      setSetupForm({ token: '', cafeName: '', adminPassword: '', panelPassword: '' });
      await store.syncFromAPI();
    } catch (error) { setAuthError(error instanceof Error ? error.message : tr('Setup failed.')); }
    finally { setAuthLoading(false); }
  };
  const handleAdminLogout = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error(tr('Sign-out failed. Please try again.'));
      setIsAdminAuthed(false); rememberSignIn(false); store.clearPrivateData(); window.history.replaceState({}, '', workspaceHome());
    } catch (error) { setAuthError(error instanceof Error ? error.message : tr('Sign-out failed.')); }
  };

  const settings = store.getSettings();
  const categories = store.getCategories();
  const menuItems = store.getMenuItems();
  const menuVariants = store.getMenuVariants();
  const staffList = store.getStaff();
  const shifts = store.getShifts();
  const orders = store.getOrders();
  const orderItems = store.getOrderItems();
  const expenses = store.getExpenses();
  const tasksList = store.getTasks();
  const stockItems = store.getStockItems();
  const customers = store.getCustomers();
  const promotions = store.getPromotions();
  const initialSyncResolved = store.isInitialSyncResolved();

  // Dynamically update CSS root variables for brand theme
  useEffect(() => {
    if (settings.brandPrimary) document.documentElement.style.setProperty('--brand-primary', settings.brandPrimary);
    if (settings.brandSecondary) document.documentElement.style.setProperty('--brand-secondary', settings.brandSecondary);
  }, [settings.brandPrimary, settings.brandSecondary]);

  useEffect(() => { applyAppearance(settings.appearance); }, [settings.appearance]);

  useEffect(() => {
    if (isAdminView) {
      document.title = workspaceTitle(settings.cafeName, 'admin');
      return;
    }
    if (isPanelView) {
      document.title = workspaceTitle(settings.cafeName, 'daily panel');
      return;
    }
    document.title = brandTitle(settings.cafeName, 'menu');
  }, [settings.cafeName, isAdminView, isPanelView]);

  useEffect(() => { applyFavicon(settings.logoUrl); }, [settings.logoUrl]);

  useEffect(() => {
    if (isWorkspace || firstVisitSplashSeen) { setSplashReady(true); return; }
    if (initialSyncResolved) {
      const timer = window.setTimeout(() => setSplashReady(true), 850);
      return () => window.clearTimeout(timer);
    }
    setSplashReady(false);
    return;
  }, [isWorkspace, firstVisitSplashSeen, initialSyncResolved]);

  useEffect(() => {
    if (isWorkspace || firstVisitSplashSeen || !splashReady) return;
    setFirstVisitSplashSeen(true);
    try { localStorage.setItem('chth_public_menu_seen', '1'); } catch { /* storage unavailable */ }
  }, [isWorkspace, firstVisitSplashSeen, splashReady]);

  if (componentScreen) {
    return <div className="ws app-shell min-h-dvh"><main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full"><PickerComponentShowcase /></main></div>;
  }

  /* ------------------------------------------------------------ Workspace */
  if (isWorkspace) {
    if (!isAdminAuthed && setupRequired && isAdminView) {
      const updateSetup = (field: keyof typeof setupForm) => (e: React.ChangeEvent<HTMLInputElement>) => setSetupForm(form => ({ ...form, [field]: e.target.value }));
      return (
        <div className="ws ws-auth">
          <form className="ws-auth-card" aria-busy={authLoading} onSubmit={handleSetup}>
            <div>
              <span className="ws-brand-mark" style={{ width: 48, height: 48, marginBottom: 20 }}><Lock width={22} height={22} /></span>
              <h1>{tr('Set up your café')}</h1>
              <p>{tr('Choose the passwords for the admin and the daily panel. Staff use the panel password on the café\'s devices.')}</p>
            </div>
            {authError && <Notice tone="danger">{authError}</Notice>}
            <Field label={tr('Setup code')} hint={tr('From your deploy link, or the SETUP_TOKEN secret you set on the Worker.')}>{(id, hint) => (
              <Input id={id} aria-describedby={hint} autoComplete="off" required value={setupForm.token} onChange={updateSetup('token')} />
            )}</Field>
            <Field label={tr('Café name')} optional>{id => (
              <Input id={id} autoComplete="organization" maxLength={100} value={setupForm.cafeName} onChange={updateSetup('cafeName')} />
            )}</Field>
            <Field label={tr('Admin password')} hint={tr('At least 10 characters.')}>{(id, hint) => (
              <Input id={id} aria-describedby={hint} type="password" autoComplete="new-password" required minLength={10} value={setupForm.adminPassword} onChange={updateSetup('adminPassword')} />
            )}</Field>
            <Field label={tr('Panel password')} hint={tr('At least 10 characters, different from the admin password.')}>{(id, hint) => (
              <Input id={id} aria-describedby={hint} type="password" autoComplete="new-password" required minLength={10} value={setupForm.panelPassword} onChange={updateSetup('panelPassword')} />
            )}</Field>
            <Button type="submit" variant="primary" size="lg" block loading={authLoading}>{authLoading ? tr('Setting up…') : tr('Finish setup')}</Button>
          </form>
        </div>
      );
    }
    if (!isAdminAuthed) {
      return (
        <div className="ws ws-auth">
          <form className="ws-auth-card" aria-busy={authLoading} onSubmit={handleAdminLogin}>
            <div>
              <span className="ws-brand-mark" style={{ width: 48, height: 48, marginBottom: 20 }}><Lock width={22} height={22} /></span>
              <h1>{tr(isPanelView ? '{cafeName} daily panel' : '{cafeName} admin', { cafeName: settings.cafeName })}</h1>
              <p>{isPanelView ? tr('Sign in to take orders, run the checklist, and clock the team in.') : tr('Sign in to manage finances, menu, stock, staff, and settings.')}</p>
            </div>
            {authError && <Notice tone="danger">{authError}</Notice>}
            {setupRequired && isPanelView && <Notice tone="info">{tr('This café is not set up yet. Open the admin to choose the passwords first.')}</Notice>}
            <Field label={isPanelView ? tr('Panel password') : tr('Admin password')}>{id => (
              <Input id={id} type="password" autoComplete="current-password" autoFocus required value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)} />
            )}</Field>
            <Button type="submit" variant="primary" size="lg" block loading={authLoading}>{authLoading ? tr('Checking…') : tr('Sign in')}</Button>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
              <Button variant="ghost" size="sm" onClick={e => toggleTheme(e.currentTarget)} icon={theme === 'dark' ? <Sun /> : <Moon />}>{theme === 'dark' ? tr('Light appearance') : tr('Dark appearance')}</Button>
              <LanguageSelect variant="button" />
            </div>
          </form>
        </div>
      );
    }

    const shellProps = {
      cafeName: settings.cafeName,
      logoUrl: settings.logoUrl,
      theme,
      onToggleTheme: toggleTheme,
      onSignOut: handleAdminLogout,
      pendingSaves: store.pendingSaves,
      saveError: store.saveError,
      onDismissError: () => store.dismissSaveError(),
      offline: store.offline,
      queuedChanges: store.queuedCount,
      rejectedChanges: store.getRejectedChanges(),
      onDismissRejected: () => { void store.dismissRejectedChanges(); }
    };

    if (isPanelView) {
      const liveOrders = orders.filter(o => ['pending', 'preparing', 'ready'].includes(o.status)).length;
      const openTasks = tasksList.filter(t => t.status !== 'completed').length;
      const panelNav: NavItem<PanelSection>[] = [
        { id: 'orders', label: tr('Orders'), icon: ShoppingBag, badge: liveOrders },
        { id: 'kitchen', label: tr('Kitchen'), icon: ChefHat },
        { id: 'pos', label: tr('New order'), icon: Plus },
        { id: 'customers', label: tr('Customer club'), icon: Contact },
        { id: 'events', label: tr('Events'), icon: CalendarDays },
        { id: 'tasks', label: tr('Checklist'), icon: CheckSquare, badge: openTasks },
        { id: 'shifts', label: tr('Clock in / out'), icon: Clock }
      ];
      return (
        <WorkspaceShell kind="Panel" nav={panelNav} active={panelSection} onNavigate={setPanelSection} {...shellProps}>
          {panelSection === 'events' ? <EventManager settings={settings} mode="panel" /> : panelSection === 'kitchen' ? <KitchenDisplay settings={settings} orders={orders} orderItems={orderItems} onStateChange={refresh} /> : <PanelManager
            section={panelSection}
            onNavigate={setPanelSection}
            settings={settings}
            orders={orders}
            orderItems={orderItems}
            tasks={tasksList}
            staffList={staffList}
            shifts={shifts}
            menuItems={menuItems}
            categories={categories}
            menuVariants={menuVariants}
            customers={customers}
            promotions={promotions}
            onStateChange={refresh}
          />}
        </WorkspaceShell>
      );
    }

    const lowStock = stockItems.filter(i => i.quantity <= i.minThreshold).length;
    const adminNav: NavItem<AdminTab>[] = [
      { id: 'financials', label: tr('Finances'), icon: TrendingUp, group: tr('Business') },
      { id: 'customers', label: tr('Customer club'), icon: Contact, group: tr('Business') },
      { id: 'events', label: tr('Events'), icon: CalendarDays, group: tr('Business') },
      { id: 'menu_admin', label: tr('Menu'), icon: UtensilsCrossed, group: tr('Catalogue') },
      { id: 'promotions', label: tr('Promotions'), icon: BadgePercent, group: tr('Catalogue') },
      { id: 'stock', label: tr('Stock'), icon: Boxes, group: tr('Catalogue'), badge: lowStock },
      { id: 'staff', label: tr('Staff & shifts'), icon: Users, group: tr('Team') },
      { id: 'tasks', label: tr('Checklist'), icon: CheckSquare, group: tr('Team') },
      { id: 'settings', label: tr('Settings'), icon: Settings, group: tr('Café') }
    ];
    return (
      <WorkspaceShell
        kind="Admin"
        nav={adminNav}
        active={adminTab}
        onNavigate={setAdminTab}
        {...shellProps}
      >
        {adminTab === 'financials' && <FinancialTracker settings={settings} orders={orders} expenses={expenses} categories={categories} menuItems={menuItems} onFinancialsUpdated={refresh} />}
        {adminTab === 'customers' && <CustomerClub settings={settings} customers={customers} orders={orders} orderItems={orderItems} categories={categories} canDelete onChanged={refresh} />}
        {adminTab === 'events' && <EventManager settings={settings} mode="admin" />}
        {adminTab === 'tasks' && <TaskManager tasks={tasksList} staffList={staffList} onTasksUpdated={refresh} />}
        {adminTab === 'menu_admin' && <MenuAdmin settings={settings} categories={categories} menuItems={menuItems} menuVariants={menuVariants} onMenuUpdated={refresh} />}
        {adminTab === 'promotions' && <Promotions settings={settings} categories={categories} menuItems={menuItems} promotions={promotions} onChanged={refresh} />}
        {adminTab === 'stock' && <StockManagement settings={settings} stockItems={stockItems} onStockUpdated={refresh} />}
        {adminTab === 'staff' && <TimeTracker settings={settings} staffList={staffList} shifts={shifts} onShiftUpdated={refresh} />}
        {adminTab === 'settings' && <SettingsPanel settings={settings} onSettingsUpdated={refresh} />}
      </WorkspaceShell>
    );
  }

  /* ---------------------------------------------------------- Public menu */
  return (
    <div className="app-shell app-menu min-h-dvh bg-zinc-950 text-zinc-100 flex flex-col selection:bg-amber-500 selection:text-zinc-950 font-sans antialiased">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 flex-1 w-full">
        {store.pendingSaves > 0 && <p role="status" className="mb-4 rounded-xl border border-amber-500/30 p-3 text-amber-400">{tr('Saving {pendingSaves} change(s)…', { pendingSaves: store.pendingSaves })}</p>}
        {store.saveError && <div role="alert" className="mb-4 rounded-xl border border-rose-500/40 p-4 text-rose-300">{store.saveError}<button type="button" onClick={() => store.dismissSaveError()} className="ms-4 underline">{tr('Dismiss')}</button></div>}
        {splashReady || firstVisitSplashSeen
          ? <PublicMenu settings={settings} categories={categories} menuItems={menuItems} menuVariants={menuVariants} promotions={promotions} onOrderCreated={refresh} theme={theme} />
          : <PublicMenuSplash settings={settings} />}
      </main>
    </div>
  );
};
