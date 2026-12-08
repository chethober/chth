import React, { useEffect, useState } from 'react';
import type { BusinessVertical, ModuleId, ModuleMetadata, PlanTier } from '@chth/types';
import {
  ChthCookieNotice,
  ChthFooter,
  ChthNavbar,
  LocaleProvider,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { APP_STRINGS } from './i18n.ts';
import { Landing, type VerticalPresetView } from './Landing.tsx';
import { Onboarding } from './Onboarding.tsx';
import { Dashboard } from './Dashboard.tsx';

function AppShell() {
  const { locale } = useLocale();
  const t = useTranslator(APP_STRINGS);

  const [path, setPath] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));
  const [verticals, setVerticals] = useState<VerticalPresetView[]>([]);
  const [modules, setModules] = useState<ModuleMetadata[]>([]);
  const [me, setMe] = useState<Record<string, any> | null>(null);
  const [unauth, setUnauth] = useState(false);

  const [launchVertical, setLaunchVertical] = useState<BusinessVertical>('cafe');
  const [launchModules, setLaunchModules] = useState<ModuleId[]>(['cafe-menu', 'inventory', 'loyalty']);
  const [launchTier, setLaunchTier] = useState<PlanTier>('starter');
  const [selectedTenantId, setSelectedTenantId] = useState('');

  const navigate = (nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath + window.location.search);
    }
    setPath(nextPath);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    void fetch('/api/verticals')
      .then((r) => r.json())
      .then((d: any) => {
        setVerticals(d.verticals ?? []);
        setModules(d.modules ?? []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (path.startsWith('/dashboard') || path.startsWith('/onboarding')) {
      setUnauth(false);
      void fetch('/api/me', { credentials: 'same-origin' })
        .then((r) => (r.status === 401 ? (setUnauth(true), null) : r.json()))
        .then((d: any) => {
          if (d) {
            setMe(d);
            if (d.tenants?.[0]?.id) setSelectedTenantId(d.tenants[0].id);
          }
        })
        .catch(() => {});
    }
  }, [path]);

  return (
    <div className="chth-shell-page">
      <ChthNavbar
        product="app"
        overlay={path === '/'}
        home="/"
        leadHref="/onboarding"
        account={{ href: '/dashboard', label: t('Control Plane') }}
        onNavigate={navigate}
      />

      <main style={{ flex: 1 }} key={locale}>
        {path.startsWith('/onboarding') ? (
          <Onboarding
            verticals={verticals}
            modules={modules}
            me={me}
            unauth={unauth}
            initialVertical={launchVertical}
            initialModules={launchModules}
            initialTier={launchTier}
            onBackLanding={() => navigate('/')}
          />
        ) : path.startsWith('/dashboard') ? (
          <Dashboard
            me={me}
            unauth={unauth}
            selectedTenantId={selectedTenantId}
            onStartNew={() => navigate('/onboarding')}
            onBackLanding={() => navigate('/')}
          />
        ) : (
          <Landing
            verticals={verticals}
            modules={modules}
            onLaunch={(v, mods, tier) => {
              setLaunchVertical(v);
              setLaunchModules(mods);
              setLaunchTier(tier);
              navigate('/onboarding');
            }}
            onOpenDashboard={() => navigate('/dashboard')}
          />
        )}
      </main>

      <ChthFooter product="app" />
      <ChthCookieNotice />
    </div>
  );
}

export default function App() {
  return (
    <LocaleProvider>
      <AppShell />
    </LocaleProvider>
  );
}
