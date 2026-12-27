import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { setLocale, tr, useLocale, type Locale } from './i18n';
import { UiLocaleProvider } from '@chth/ui';
import { installWorkspaceHeader } from './utils/workspace';
import './index.css';
import './styles/design-system.css';
import './styles/public-menu.css';
import '@chth/ui/heroui.css';
import '@chth/ui/styles.css';
import './styles/workspace.css';
import './styles/events.css';
import './styles/operations.css';

installWorkspaceHeader();

function Root() {
  const locale = useLocale();
  return (
    <UiLocaleProvider locale={locale} translate={(key, vars) => tr(key, vars)} onLocaleChange={(next) => setLocale(next as Locale)}>
      <App />
    </UiLocaleProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);

// Production only: in development Vite serves source files that a cached copy would hide.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
