import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Globe,
  MoreHorizontal,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { Notice, Button, PageContext } from './primitives.tsx';
import { useSetLocale, useUiLocale, useUiTranslator } from './locale.tsx';
import { dirOf, formatNumber } from '../kit/locales.js';
import { ChthNavbar, ChthTabs, type ChthTabItem } from '../ChthChrome.tsx';
import { HeroDrawer } from '../heroui.tsx';
import { B2BAdSlot } from '../B2BAdSlot.tsx';

export interface NavSection {
  /** Element id on the page to scroll to. */
  anchor: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface NavItem<T extends string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group?: string;
  badge?: number;
  /** Parts of the page, listed under the item while it is open; each jumps to its anchor. */
  sections?: NavSection[];
}

export interface WorkspaceShellProps<T extends string = string> {
  kind: string;
  /** Optional CHTH product accent key for the top navbar. */
  product?: string;
  /** Tenant and platform apps. */
  businessName?: string;
  /** Café call sites. Same value as businessName. */
  cafeName?: string;
  logoUrl?: string | null;
  nav: NavItem<T>[];
  active: T;
  onNavigate: (id: T) => void;
  theme: 'dark' | 'light';
  /** Switches the theme. The café passes the button so the change can spread from it. */
  onToggleTheme: (origin: HTMLElement) => void;
  onSignOut?: () => void;
  pendingSaves?: number;
  saveError?: string;
  onDismissError?: () => void;
  offline?: boolean;
  queuedChanges?: number;
  rejectedChanges?: Array<{ seq: number; label: string; reason: string }>;
  onDismissRejected?: () => void;
  showB2BAdSlot?: boolean;
  /** Café daily panel: the "live" hint in the navbar. */
  showLive?: boolean;
  /** Café: fetch /api/platform-notice. */
  showPlatformNotice?: boolean;
  topBanner?: React.ReactNode;
  children: React.ReactNode;
}

export type WorkspaceNavItem<T extends string = string> = NavItem<T>;

function SyncStatus({
  pendingSaves,
  saveError,
  offline,
  queuedChanges,
}: {
  pendingSaves: number;
  saveError: string;
  offline: boolean;
  queuedChanges: number;
}) {
  const tr = useUiTranslator();
  const locale = useUiLocale();
  const q = formatNumber(queuedChanges, locale);
  const p = formatNumber(pendingSaves, locale);
  if (saveError) {
    return (
      <span className="ws-sync" data-state="error" title={tr('Not saved')}>
        <AlertCircle width={14} height={14} aria-hidden="true" />
        <span className="ws-sync__text">{tr('Not saved')}</span>
      </span>
    );
  }
  if (offline) {
    const label = queuedChanges ? tr('Offline · {queuedChanges} waiting', { queuedChanges: q }) : tr('Offline');
    return (
      <span className="ws-sync" data-state="offline" role="status" title={label}>
        <WifiOff width={14} height={14} aria-hidden="true" />
        <span className="ws-sync__text">{label}</span>
      </span>
    );
  }
  if (queuedChanges > 0) {
    const label = tr('Sending {queuedChanges}…', { queuedChanges: q });
    return (
      <span className="ws-sync" data-state="saving" role="status" title={label}>
        <RefreshCw width={14} height={14} className="ws-spin" aria-hidden="true" />
        <span className="ws-sync__text">{label}</span>
      </span>
    );
  }
  if (pendingSaves > 0) {
    const label = tr('Saving {pendingSaves}…', { pendingSaves: p });
    return (
      <span className="ws-sync" data-state="saving" role="status" title={label}>
        <RefreshCw width={14} height={14} className="ws-spin" aria-hidden="true" />
        <span className="ws-sync__text">{label}</span>
      </span>
    );
  }
  return (
    <span className="ws-sync" role="status" title={tr('Saved')}>
      <CheckCircle2 width={14} height={14} aria-hidden="true" />
      <span className="ws-sync__text">{tr('Saved')}</span>
    </span>
  );
}

/** Optional notice line fetched from PLATFORM_URL. */
function PlatformNotice() {
  const tr = useUiTranslator();
  const [notice, setNotice] = useState<{ text: string; url: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/platform-notice')
      .then((r) => (r.ok ? (r.json() as Promise<{ notice?: { text: string; url: string | null } | null }>) : null))
      .then((data) => {
        if (live && data?.notice?.text) setNotice(data.notice);
      })
      .catch(() => {
        /* no notice */
      });
    return () => {
      live = false;
    };
  }, []);
  if (!notice) return null;
  const body = (
    <>
      <span className="ws-platform-tag">{tr('CHTH')}</span>
      <span className="ws-platform-text">{notice.text}</span>
      {notice.url && <ArrowUpRight width={14} height={14} aria-hidden="true" />}
    </>
  );
  return notice.url ? (
    <a className="ws-platform" href={notice.url} target="_blank" rel="noopener noreferrer">
      {body}
    </a>
  ) : (
    <div className="ws-platform" role="note">
      {body}
    </div>
  );
}

/**
 * Icon-only direct fa/en language toggle sharing the chth_lang cookie across all CHTH surfaces.
 */
export function LanguageSelect({ variant = 'nav', collapsed }: { variant?: 'nav' | 'button'; collapsed?: boolean }) {
  const locale = useUiLocale();
  const setLocale = useSetLocale();
  const next = locale === 'fa' ? 'en' : 'fa';
  const label = next === 'en' ? 'English' : 'فارسی';
  return (
    <button
      type="button"
      className={
        variant === 'nav'
          ? 'chth-nav__icon chth-lang-toggle ws-lang ws-touch-btn'
          : 'chth-btn chth-btn--ghost chth-btn--sm chth-lang-toggle ws-lang ws-touch-btn'
      }
      title={collapsed ? label : label}
      aria-label={label}
      onClick={() => setLocale(next)}
    >
      <Globe width={16} height={16} aria-hidden="true" />
    </button>
  );
}

const DESKTOP_MEDIA = '(min-width: 1024px)';

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(DESKTOP_MEDIA).matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(DESKTOP_MEDIA);
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}

/**
 * Unified workspace frame for Daily, Admin, chth-app dashboard, and chth-ad console:
 * - Two-side ChthNavbar (toggles on inline-start, brand centered, sync/account on inline-end)
 * - Responsive navigation dock matching the public storefront: bottom tab-bar on mobile,
 *   vertical inline-start rail on desktop, shared --tabbar-h and smooth resize animation
 * - Overflow "More" drawer when navigation exceeds 5 items so every section stays reachable
 */
export function WorkspaceShell<T extends string>(props: WorkspaceShellProps<T>) {
  const locale = useUiLocale();
  const tr = useUiTranslator();
  const isDesktop = useIsDesktop();
  const isRtl = dirOf(locale) === 'rtl';
  const businessName = props.businessName || props.cafeName || '';
  const {
    kind,
    product = 'cafe',
    logoUrl,
    nav,
    active,
    onNavigate,
    theme,
    onToggleTheme,
    onSignOut,
    pendingSaves = 0,
    saveError = '',
    onDismissError,
    offline = false,
    queuedChanges = 0,
    rejectedChanges = [],
    onDismissRejected,
    showB2BAdSlot,
    showLive = false,
    showPlatformNotice = false,
    children,
  } = props;

  const [moreOpen, setMoreOpen] = useState(false);

  const current = nav.find((item) => item.id === active);
  const hasOverflow = nav.length > 5;
  const primaryNav = hasOverflow ? nav.slice(0, 4) : nav;
  const overflowNav = hasOverflow ? nav.slice(4) : [];
  const isOverflowActive = overflowNav.some((item) => item.id === active);
  const overflowBadge = overflowNav.reduce((sum, item) => sum + (item.badge || 0), 0);

  const overflowGroups = overflowNav.reduce<Record<string, NavItem<T>[]>>((acc, item) => {
    const key = item.group || '';
    (acc[key] ||= []).push(item);
    return acc;
  }, {});

  const go = (id: T, anchor?: string) => {
    onNavigate(id);
    setMoreOpen(false);
    if (anchor) {
      setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } else if (id !== active) {
      window.scrollTo({ top: 0 });
    }
  };

  const tabItems: ChthTabItem[] = [
    ...primaryNav.map(({ id, label, icon: Icon, badge }) => ({
      id,
      label,
      icon: <Icon className="ws-tab-icon" />,
      active: active === id,
      ariaLabel: badge ? `${label}, ${formatNumber(badge, locale)}` : label,
      badge: badge ? <span className="sf-tab-badge">{formatNumber(badge, locale)}</span> : undefined,
      onClick: () => go(id),
    })),
    ...(hasOverflow
      ? [
          {
            id: '__more__',
            label: tr('More'),
            icon: <MoreHorizontal width={18} height={18} aria-hidden="true" />,
            active: isOverflowActive || moreOpen,
            ariaLabel: overflowBadge
              ? `${tr('More')}, ${formatNumber(overflowBadge, locale)}`
              : tr('More'),
            badge: overflowBadge > 0 ? <span className="sf-tab-badge">{formatNumber(overflowBadge, locale)}</span> : undefined,
            onClick: () => setMoreOpen(true),
          },
        ]
      : []),
  ];

  // Admin pages are labelled by their nav group; the daily panel by the day it is running.
  const page = current && {
    icon: current.icon,
    eyebrow:
      current.group ||
      new Date().toLocaleDateString(locale === 'fa' ? 'fa-IR' : locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
  };

  const drawerPlacement = isDesktop ? (isRtl ? 'right' : 'left') : 'bottom';
  const navLabel = tr(kind === 'Admin' ? 'Admin navigation' : 'Panel navigation');

  return (
    <div className="ws ws-shell" data-kind={kind.toLowerCase()}>
      <ChthNavbar
        product={product}
        home="/"
        brand={{
          name: businessName || tr(kind),
          logoUrl: logoUrl ?? undefined,
          status: current?.label,
        }}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogoClick={() => {
          if (nav[0]) go(nav[0].id);
        }}
        extra={
          <div className="ws-nav-status">
            {showLive && (
              <span className="ws-live-dot" role="img" aria-label={tr('Live · syncs every 15s')} title={tr('Live · syncs every 15s')} />
            )}
            <SyncStatus
              pendingSaves={pendingSaves}
              saveError={saveError}
              offline={offline}
              queuedChanges={queuedChanges}
            />
          </div>
        }
        account={
          onSignOut
            ? {
                signedIn: true,
                loginHref: '/',
                logoutLabel: tr('Sign out'),
                onLogout: onSignOut,
              }
            : null
        }
      />

      <div className="ws-main">
        <main id="workspace-main" className="ws-content">
          {props.topBanner}
          {showPlatformNotice && <PlatformNotice />}
          {offline && (
            <div style={{ marginBlockEnd: 20 }}>
              <Notice tone="warning" role="status">
                {tr('No connection. New orders and order status changes are kept on this device and sent when the connection is back; other changes need a connection.')}
              </Notice>
            </div>
          )}
          {rejectedChanges.length > 0 && (
            <div style={{ marginBlockEnd: 20 }}>
              <Notice
                tone="danger"
                role="alert"
                action={
                  <Button size="sm" variant="ghost" onClick={onDismissRejected}>
                    {tr('Dismiss')}
                  </Button>
                }
              >
                {rejectedChanges.length === 1
                  ? tr('A change made offline was refused when it was sent. Re-enter it if it is still needed:')
                  : tr('Changes made offline were refused when they were sent. Re-enter them if they are still needed:')}
                <ul style={{ marginBlock: 'var(--chth-space-6) 0', paddingInlineStart: 18 }}>
                  {rejectedChanges.map((change) => (
                    <li key={change.seq}>
                      {change.label}: {change.reason}
                    </li>
                  ))}
                </ul>
              </Notice>
            </div>
          )}
          {saveError && (
            <div style={{ marginBlockEnd: 20 }}>
              <Notice
                tone="danger"
                action={
                  <Button size="sm" variant="ghost" onClick={onDismissError}>
                    {tr('Dismiss')}
                  </Button>
                }
              >
                {saveError}
              </Notice>
            </div>
          )}
          {current?.sections && current.sections.length > 0 && (
            <div className="ws-section-anchors" role="group" aria-label={tr('{label} sections', { label: current.label })}>
              {current.sections.map(({ anchor, label: sectionLabel, icon: SectionIcon }) => (
                <Button
                  key={anchor}
                  size="sm"
                  variant="soft"
                  icon={<SectionIcon className="ws-anchor-icon" />}
                  onClick={() => go(current.id, anchor)}
                >
                  {sectionLabel}
                </Button>
              ))}
            </div>
          )}
          <PageContext.Provider value={page || null}>{children}</PageContext.Provider>
          {showB2BAdSlot && (
            <div className="ws-ad-slot">
              <B2BAdSlot />
            </div>
          )}
        </main>
      </div>

      {tabItems.length > 0 && (
        <div className="ws-dock">
          <ChthTabs className="ws-tabs" ariaLabel={navLabel} items={tabItems} />
        </div>
      )}

      {hasOverflow && (
        <HeroDrawer isOpen={moreOpen} onOpenChange={setMoreOpen}>
          <HeroDrawer.Backdrop>
            <HeroDrawer.Content placement={drawerPlacement}>
              <HeroDrawer.Dialog>
                {!isDesktop && <HeroDrawer.Handle />}
                <HeroDrawer.CloseTrigger />
                <HeroDrawer.Header>
                  <HeroDrawer.Heading>{tr('More sections')}</HeroDrawer.Heading>
                </HeroDrawer.Header>
                <HeroDrawer.Body>
                  <nav className="ws-more-list" aria-label={tr('More sections')}>
                    {Object.entries(overflowGroups).map(([group, items]) => (
                      <div key={group || 'more'} className="ws-more-group">
                        {group && <div className="ws-nav-label">{group}</div>}
                        {items.map(({ id, label, icon: Icon, badge, sections }) => {
                          const isActive = active === id;
                          return (
                            <React.Fragment key={id}>
                              <button
                                type="button"
                                className="ws-more-item"
                                aria-current={isActive ? 'page' : undefined}
                                onClick={() => go(id)}
                              >
                                <span className="ws-more-item__icon" aria-hidden="true">
                                  <Icon />
                                </span>
                                <span className="ws-more-item__label">{label}</span>
                                {!!badge && <span className="ws-nav-count">{formatNumber(badge, locale)}</span>}
                              </button>
                              {isActive && sections && sections.length > 0 && (
                                <div className="ws-nav-sub" role="group" aria-label={tr('{label} sections', { label })}>
                                  {sections.map(({ anchor, label: sectionLabel, icon: SectionIcon }) => (
                                    <button key={anchor} type="button" className="ws-nav-subitem" onClick={() => go(id, anchor)}>
                                      <SectionIcon />
                                      <span>{sectionLabel}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    ))}
                  </nav>
                </HeroDrawer.Body>
              </HeroDrawer.Dialog>
            </HeroDrawer.Content>
          </HeroDrawer.Backdrop>
        </HeroDrawer>
      )}
    </div>
  );
}
