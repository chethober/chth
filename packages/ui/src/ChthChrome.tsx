import React, { useEffect, useRef, type ReactNode } from 'react';
import { ClipboardList, Globe, LogOut, ShieldCheck, User } from 'lucide-react';
import { Tooltip as HeroTooltip } from '@heroui/react';
import {
  cookieNoticeModel,
  navbarModel,
  type NavbarOptions,
} from './kit/shell.js';
import { footerModel, type FooterOptions } from './kit/footer.js';
import { useSetLocale, useUiLocale } from './react/locale.tsx';
import { PUBLIC_COPY, publicLang } from './public/copy.ts';
import { toast } from './heroui.tsx';

export { toast };

export interface ChthNavbarBrand {
  name: string;
  logoUrl?: string;
  mark?: ReactNode;
  status?: string;
  statusOpen?: boolean;
}

export interface ChthNavbarLink {
  href: string;
  label: string;
  active?: boolean;
  icon?: ReactNode;
}

export interface ChthNavbarPanelLink {
  href: string;
  label?: string;
}

export interface ChthNavbarSessionAccount {
  signedIn: boolean;
  loginHref: string;
  loginLabel?: string;
  logoutLabel?: string;
  onLogout?: () => void;
  daily?: ChthNavbarPanelLink | null;
  admin?: ChthNavbarPanelLink | null;
}

export type ChthNavbarAccount =
  | { href: string; label?: string }
  | ChthNavbarSessionAccount
  | null;

export interface ChthNavbarProps extends Omit<NavbarOptions, 'account'> {
  product: 'app' | 'ad' | 'cafe' | 'gym' | 'shop' | 'wtf' | string;
  overlay?: boolean;
  flagBase?: string;
  extra?: ReactNode;
  startExtra?: ReactNode;
  onNavigate?: (href: string) => void;
  onLogoClick?: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: (origin: HTMLElement) => void;
  brand?: ChthNavbarBrand;
  account?: ChthNavbarAccount;
}

function isSessionAccount(account: ChthNavbarAccount | undefined): account is ChthNavbarSessionAccount {
  return Boolean(account && typeof account === 'object' && 'signedIn' in account);
}

function NavIconTooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <HeroTooltip delay={200} closeDelay={0}>
      <HeroTooltip.Trigger className="chth-nav__tip-trigger">{children}</HeroTooltip.Trigger>
      <HeroTooltip.Content className="chth-nav__tooltip" showArrow placement="bottom">
        {label}
      </HeroTooltip.Content>
    </HeroTooltip>
  );
}

export function ChthNavbar({
  product,
  overlay = false,
  home = '/',
  leadHref,
  words,
  account,
  extra,
  startExtra,
  onNavigate,
  onLogoClick,
  theme,
  onToggleTheme,
  brand,
}: ChthNavbarProps) {
  const locale = useUiLocale();
  const setLocale = useSetLocale();
  const navRef = useRef<HTMLElement>(null);
  const copy = PUBLIC_COPY[publicLang(locale)];
  const sessionAccount = isSessionAccount(account) ? account : null;
  const legacyAccount = isSessionAccount(account) ? null : account;

  const nav = navbarModel(locale, product, {
    home,
    leadHref,
    words: words ?? (brand ? [brand.name, brand.status].filter((part): part is string => Boolean(part)) : undefined),
    account: sessionAccount || (brand && legacyAccount === undefined) ? null : legacyAccount,
  });
  const nextLocale = locale === 'fa' ? 'en' : 'fa';
  const langLabel = copy.switchLanguage;
  const themeLabel = copy.toggleTheme;

  useEffect(() => {
    if (typeof window !== 'undefined' && navRef.current) {
      window.chthShell?.startNav(navRef.current as unknown as ParentNode);
    }
  }, [locale, product]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!onNavigate || href.startsWith('#') || href.startsWith('/api/') || /^https?:\/\//.test(href)) return;
    e.preventDefault();
    onNavigate(href);
  };

  const handleLogoClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (onLogoClick) {
      e.preventDefault();
      onLogoClick();
      return;
    }
    handleLinkClick(e, href);
  };

  return (
    <header
      key={locale}
      ref={navRef}
      className={`chth-nav${overlay ? ' chth-nav--overlay' : ''}`}
      data-chth-nav=""
    >
      <div className="chth-nav__pill">
        <div className="chth-nav__start">
          <NavIconTooltip label={langLabel}>
            <button
              type="button"
              className="chth-nav__icon chth-lang-toggle"
              aria-label={langLabel}
              onClick={() => setLocale(nextLocale)}
            >
              <Globe width={16} height={16} aria-hidden="true" />
            </button>
          </NavIconTooltip>

          <NavIconTooltip label={themeLabel}>
            <button
              type="button"
              className="chth-theme chth-nav__icon"
              data-chth-theme-toggle={onToggleTheme ? undefined : ''}
              aria-label={themeLabel}
              aria-pressed={onToggleTheme && theme ? theme === 'dark' : false}
              onClick={onToggleTheme ? (e) => onToggleTheme(e.currentTarget) : undefined}
              dangerouslySetInnerHTML={{
                __html:
                  '<svg class="chth-theme__sun" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
                  + '<svg class="chth-theme__moon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
              }}
            />
          </NavIconTooltip>

          <a
            key={locale}
            className="chth-nav__lead"
            href={nav.leadHref}
            data-chth-type={brand ? undefined : JSON.stringify(nav.words)}
            onClick={(e) => handleLogoClick(e, nav.leadHref)}
          >
            <span className="chth-nav__type">{nav.words[0] ?? 'CHTH'}</span>
            {!brand && <span className="chth-nav__caret" aria-hidden="true" />}
            {brand?.status && (
              <span className={`chth-nav__status${brand.statusOpen ? ' is-open' : ''}`}>
                {brand.status}
              </span>
            )}
          </a>
          {startExtra}
        </div>

        {brand ? (
          <a
            className="chth-nav__logo"
            href={nav.home}
            aria-label={brand.name}
            onClick={(e) => handleLogoClick(e, nav.home)}
          >
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt="" width={28} height={28} />
            ) : (
              brand.mark ?? <span className="chth-nav__mark">{brand.name.trim().slice(0, 1) || 'C'}</span>
            )}
          </a>
        ) : (
          <a
            className="chth-nav__logo"
            href={nav.home}
            aria-label={nav.homeLabel}
            onClick={(e) => handleLogoClick(e, nav.home)}
            dangerouslySetInnerHTML={{ __html: nav.logoSvg }}
          />
        )}

        <div className="chth-nav__end">
          {extra}
          {sessionAccount ? (
            sessionAccount.signedIn ? (
              <>
                {sessionAccount.daily && (
                  <NavIconTooltip label={sessionAccount.daily.label ?? copy.dailyPanel}>
                    <a
                      className="chth-nav__icon"
                      href={sessionAccount.daily.href}
                      aria-label={sessionAccount.daily.label ?? copy.dailyPanel}
                    >
                      <ClipboardList width={16} height={16} aria-hidden="true" />
                    </a>
                  </NavIconTooltip>
                )}
                {sessionAccount.admin && (
                  <NavIconTooltip label={sessionAccount.admin.label ?? copy.adminPanel}>
                    <a
                      className="chth-nav__icon"
                      href={sessionAccount.admin.href}
                      aria-label={sessionAccount.admin.label ?? copy.adminPanel}
                    >
                      <ShieldCheck width={16} height={16} aria-hidden="true" />
                    </a>
                  </NavIconTooltip>
                )}
                <NavIconTooltip label={sessionAccount.logoutLabel ?? copy.signOut}>
                  <button
                    type="button"
                    className="chth-nav__icon"
                    aria-label={sessionAccount.logoutLabel ?? copy.signOut}
                    onClick={sessionAccount.onLogout}
                  >
                    <LogOut width={16} height={16} aria-hidden="true" />
                  </button>
                </NavIconTooltip>
              </>
            ) : (
              <NavIconTooltip label={sessionAccount.loginLabel ?? copy.signIn}>
                <a
                  className="chth-nav__icon"
                  href={sessionAccount.loginHref}
                  aria-label={sessionAccount.loginLabel ?? copy.signIn}
                  onClick={(e) => handleLinkClick(e, sessionAccount.loginHref)}
                >
                  <User width={16} height={16} aria-hidden="true" />
                </a>
              </NavIconTooltip>
            )
          ) : (
            nav.account && (
              <NavIconTooltip label={nav.account.label}>
                <a
                  className="chth-nav__icon"
                  href={nav.account.href}
                  aria-label={nav.account.label}
                  onClick={(e) => handleLinkClick(e, nav.account!.href)}
                  dangerouslySetInnerHTML={{ __html: nav.userSvg }}
                />
              </NavIconTooltip>
            )
          )}
        </div>
      </div>
    </header>
  );
}

export interface ChthFooterTenant {
  name: string;
  tagline?: string;
  hours?: string;
  links?: { label: string; href: string }[];
  address?: string;
  phone?: string;
  mapHref?: string;
  social?: { label: string; href: string }[];
  linksLabel?: string;
  contactLabel?: string;
  mapLabel?: string;
}

export function ChthFooter({
  product,
  links,
  legal,
  tenant,
  onNavigate,
}: FooterOptions & { product: string; tenant?: ChthFooterTenant; onNavigate?: (href: string) => void }) {
  const locale = useUiLocale();
  const model = footerModel(locale, product, { links, legal });

  const handleTenantLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!onNavigate || href.startsWith('#') || /^https?:\/\//.test(href) || href.startsWith('tel:')) return;
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <footer className="chth-footer" data-chth-footer="">
      {tenant && (
        <div className="chth-footer__tenant">
          <div>
            <strong>{tenant.name}</strong>
            {tenant.tagline && <p>{tenant.tagline}</p>}
            {tenant.hours && <p className="chth-footer__hours">{tenant.hours}</p>}
          </div>
          {tenant.links && tenant.links.length > 0 && (
            <nav aria-label={tenant.linksLabel || tenant.name}>
              <h2>{tenant.linksLabel || tenant.name}</h2>
              {tenant.links.map((link) => (
                <a key={`${link.href}-${link.label}`} href={link.href} onClick={(e) => handleTenantLink(e, link.href)}>
                  {link.label}
                </a>
              ))}
            </nav>
          )}
          {(tenant.address || tenant.phone || tenant.mapHref || (tenant.social && tenant.social.length > 0)) && (
            <div>
              <h2>{tenant.contactLabel || tenant.name}</h2>
              {tenant.address && <p>{tenant.address}</p>}
              {tenant.phone && <a href={`tel:${tenant.phone}`}><span dir="ltr">{tenant.phone}</span></a>}
              {tenant.mapHref && (
                <a href={tenant.mapHref} target="_blank" rel="noopener noreferrer">{tenant.mapLabel || 'Map'}</a>
              )}
              {tenant.social?.map((item) => (
                <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer">{item.label}</a>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="chth-footer__cta">
        <span
          className="chth-footer__mark"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: model.logoSvg }}
        />
        <p className="chth-footer__pitch">
          <strong>{model.partOf}</strong>
          <span>{model.pitch}</span>
        </p>
        <a className="chth-footer__btn" href={model.infoUrl} target="_blank" rel="noreferrer">
          {model.explore} <span aria-hidden="true">→</span>
        </a>
      </div>
      <nav className="chth-footer__links" aria-label={model.partOf}>
        {model.links.map((link) => (
          <a key={link.id} href={link.href} target="_blank" rel="noreferrer">
            {link.label}
          </a>
        ))}
        <span className="chth-footer__year">© {model.year} CHTH</span>
      </nav>
    </footer>
  );
}

export interface ChthTabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  active?: boolean;
  badge?: ReactNode;
  href?: string;
  className?: string;
  ariaLabel?: string;
  onClick?: () => void;
}

export function ChthTabs({
  items,
  ariaLabel,
  onSelect,
  className,
}: {
  items: ChthTabItem[];
  ariaLabel?: string;
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && navRef.current) {
      window.chthShell?.startNav(navRef.current as unknown as ParentNode);
    }
  }, [items]);

  return (
    <nav
      ref={navRef}
      className={`chth-tabs${className ? ` ${className}` : ''}`}
      data-chth-tabs=""
      aria-label={ariaLabel || 'Primary'}
    >
      {items.map((item) => {
        const active = Boolean(item.active);
        const tabClass = [active ? 'is-active' : '', item.className || ''].filter(Boolean).join(' ') || undefined;
        const body = (
          <>
            {item.icon && <span className="chth-tabs__icon" aria-hidden="true">{item.icon}</span>}
            <span className="chth-tabs__label">{item.label}</span>
            {item.badge}
          </>
        );
        if (item.href && !onSelect && !item.onClick) {
          return (
            <a
              key={item.id}
              href={item.href}
              data-chth-tab=""
              className={tabClass}
              aria-label={item.ariaLabel}
              aria-current={active ? 'page' : undefined}
            >
              {body}
            </a>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            data-chth-tab=""
            className={tabClass}
            aria-label={item.ariaLabel}
            aria-current={active ? 'page' : undefined}
            onClick={() => (item.onClick ? item.onClick() : onSelect?.(item.id))}
          >
            {body}
          </button>
        );
      })}
    </nav>
  );
}

export function ChthCookieNotice({
  privacyHref = 'https://chth.wtf/privacy/',
  version = '1',
}: {
  privacyHref?: string;
  version?: string;
}) {
  const locale = useUiLocale();
  const model = cookieNoticeModel(locale);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.chthShell?.applyDismissed(document as unknown as ParentNode);
    }
  }, []);

  return (
    <aside
      className="chth-cookies"
      role="note"
      data-chth-dismiss="cookies"
      data-chth-dismiss-id={version}
    >
      <span className="chth-cookies__ico" aria-hidden="true">🍪</span>
      <p>
        {model.text}{' '}
        {privacyHref && (
          <a href={privacyHref} target="_blank" rel="noreferrer">
            {model.privacy}
          </a>
        )}
      </p>
      <button type="button" className="chth-cookies__ok" data-chth-dismiss-close="">
        {model.gotIt}
      </button>
    </aside>
  );
}
