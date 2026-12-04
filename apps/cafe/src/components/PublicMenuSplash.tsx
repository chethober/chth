import React from 'react';
import type { SettingsSelect } from '../db/schema';

interface PublicMenuSplashProps {
  settings: SettingsSelect;
}

export function PublicMenuSplash({ settings }: PublicMenuSplashProps) {
  return (
    <div className="pm-splash" role="status" aria-live="polite" aria-label={`Loading ${settings.cafeName || 'menu'}`}>
      <div className="pm-splash-card" style={{ '--pm-splash-accent': settings.brandPrimary || '#059669' } as React.CSSProperties}>
        {settings.logoUrl
          ? <img src={settings.logoUrl} alt={settings.cafeName || 'Cafe logo'} className="pm-splash-logo" />
          : <div className="pm-splash-mark" aria-hidden="true">{(settings.cafeName || 'Cafe').slice(0, 1).toUpperCase()}</div>}
        <p className="pm-splash-eyebrow">Preparing your menu</p>
        <h1 className="pm-splash-name">{settings.cafeName || 'Your cafe'}</h1>
        <p className="pm-splash-copy">{settings.tagline?.trim() || 'Fresh brews and daily favorites'}</p>
        <div className="pm-splash-progress" aria-hidden="true"><span /></div>
      </div>
    </div>
  );
}
