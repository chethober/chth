import React from 'react';
import type { GymLocale, GymNavItem, GymPublicLink } from './types.ts';
import { useGymLocale } from './useGymLocale.ts';

/** Dumbbell brand mark ported from apps/gym BRAND_MARK_SVG. */
export function GymBrandMark({ size = 28 }: { size?: number }) {
  return (
    <span className="gym-brand-mark" aria-hidden="true">
      <svg width={Math.round(size * 0.72)} height={Math.round(size * 0.72)} viewBox="0 0 32 32">
        <g fill="currentColor">
          <rect x="4" y="14.75" width="24" height="2.5" rx="1.25" />
          <rect x="8.5" y="9" width="3" height="14" rx="1.25" />
          <rect x="20.5" y="9" width="3" height="14" rx="1.25" />
          <rect x="5.5" y="11.5" width="2.25" height="9" rx="1" />
          <rect x="24.25" y="11.5" width="2.25" height="9" rx="1" />
        </g>
      </svg>
    </span>
  );
}

export interface GymTopNavbarProps {
  brandName: string;
  logoUrl?: string;
  onBrandClick?: () => void;
  accountSlot?: React.ReactNode;
  actions?: React.ReactNode;
}

export function GymTopNavbar({
  brandName,
  logoUrl,
  onBrandClick,
  accountSlot,
  actions,
}: GymTopNavbarProps) {
  return (
    <header className="gym-topbar">
      <button type="button" className="gym-brand" onClick={onBrandClick}>
        {logoUrl ? (
          <img
            src={logoUrl}
            alt=""
            width={32}
            height={32}
            style={{ borderRadius: 9, objectFit: 'cover' }}
          />
        ) : (
          <GymBrandMark />
        )}
        <span>{brandName}</span>
      </button>
      <div className="gym-topbar-actions">
        {accountSlot}
        {actions}
      </div>
    </header>
  );
}

export interface GymMobileBottomNavProps {
  items: GymNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
  /** Renders in document flow (useful for catalog previews) instead of fixed to viewport bottom. */
  inline?: boolean;
  locale?: GymLocale;
}

export function GymMobileBottomNav({
  items,
  activeId,
  onSelect,
  ariaLabel,
  inline = false,
  locale,
}: GymMobileBottomNavProps) {
  const lang = useGymLocale(locale);
  const label = ariaLabel ?? (lang === 'fa' ? 'بخش‌های اصلی' : 'Primary navigation');

  return (
    <nav
      className={`gym-bottom-nav${inline ? ' gym-bottom-nav--inline' : ''}`}
      aria-label={label}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            className={`gym-bottom-btn${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge && <span className="gym-bottom-dot" aria-hidden="true" />}
          </button>
        );
      })}
    </nav>
  );
}

export interface GymPublicNavProps {
  brandName: string;
  links: GymPublicLink[];
  onNavigate?: (href: string) => void;
  actions?: React.ReactNode;
}

export function GymPublicNav({ brandName, links, onNavigate, actions }: GymPublicNavProps) {
  return (
    <header className="gym-public-nav">
      <a
        href="/"
        className="gym-brand"
        onClick={onNavigate ? (e) => { e.preventDefault(); onNavigate('/'); } : undefined}
      >
        <GymBrandMark />
        <span>{brandName}</span>
      </a>
      <nav className="gym-public-nav-links" aria-label={brandName}>
        {links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="gym-public-link"
            aria-current={link.active ? 'page' : undefined}
            onClick={onNavigate ? (e) => { e.preventDefault(); onNavigate(link.href); } : undefined}
          >
            {link.label}
          </a>
        ))}
      </nav>
      {actions ? <div className="gym-topbar-actions">{actions}</div> : null}
    </header>
  );
}

export interface GymPublicFooterProps {
  brandName: string;
  note?: string;
  links?: GymPublicLink[];
  onNavigate?: (href: string) => void;
  locale?: GymLocale;
}

export function GymPublicFooter({ brandName, note, links = [], onNavigate, locale }: GymPublicFooterProps) {
  const lang = useGymLocale(locale);
  const copy = note ?? (lang === 'fa' ? `ساخته شده با ${brandName}` : `Powered by ${brandName}`);

  return (
    <footer className="gym-public-footer">
      <span>{copy}</span>
      {links.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="gym-public-link"
              onClick={onNavigate ? (e) => { e.preventDefault(); onNavigate(link.href); } : undefined}
            >
              {link.label}
            </a>
          ))}
        </div>
      )}
    </footer>
  );
}

export function GymPublicSurface({
  children,
  theme,
}: {
  children: React.ReactNode;
  theme?: 'light' | 'dark';
}) {
  return (
    <div className="gym-public" data-chth-product="gym" data-theme={theme}>
      {children}
    </div>
  );
}
