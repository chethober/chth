import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useUiTranslator } from '@chth/ui';
import type { BusinessSettings } from '@chth/types';
import { apiJson, currentSurface } from './offline.ts';

const DevCatalog = import.meta.env.DEV ? lazy(() => import('@chth/ui/catalog')) : null;
const PublicSurface = lazy(() => import('./surfaces/public/PublicSurface.tsx'));
const DeskSurface = lazy(() => import('./surfaces/desk/DeskSurface.tsx'));
const AdminSurface = lazy(() => import('./surfaces/admin/AdminSurface.tsx'));

export default function App() {
  const surface = currentSurface();
  const tr = useUiTranslator();
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('chth_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
    try {
      localStorage.setItem('chth_theme', theme);
    } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => {
    const sync = () => {
      const next = document.documentElement.getAttribute('data-theme');
      if (next === 'light' || next === 'dark') setTheme(next);
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    void apiJson<{ data: BusinessSettings | null }>('/api/settings')
      .then((res) => {
        if (res.data) {
          setSettings(res.data);
          document.title =
            surface === 'admin'
              ? tr('{name} · Admin', { name: res.data.business_name })
              : surface === 'desk'
                ? tr('{name} · Daily', { name: res.data.business_name })
                : res.data.business_name;
        }
      })
      .catch(() => {});
  }, [surface, tr]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  const loadingFallback = (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', opacity: 0.7 }}>
      {tr('Loading workspace…')}
    </div>
  );

  if (import.meta.env.DEV && typeof window !== 'undefined' && window.location.pathname.startsWith('/dev/ui')) {
    return (
      <Suspense fallback={loadingFallback}>
        {DevCatalog ? <DevCatalog /> : null}
      </Suspense>
    );
  }

  return (
    <Suspense fallback={loadingFallback}>
      {surface === 'admin' ? (
        <AdminSurface settings={settings} onSettingsChange={setSettings} theme={theme} onToggleTheme={toggleTheme} />
      ) : surface === 'desk' ? (
        <DeskSurface settings={settings} theme={theme} onToggleTheme={toggleTheme} />
      ) : (
        <PublicSurface settings={settings} />
      )}
    </Suspense>
  );
}
