import React, { useEffect, useRef, type ReactNode } from 'react';
import {
  cookieNoticeModel,
  navbarModel,
  themeToggleModel,
  toast,
  type NavbarOptions,
} from './kit/shell.js';
import { footerModel, type FooterOptions } from './kit/footer.js';
import { languageMenuModel } from './kit/language-menu.js';
import { useLocale } from './i18n.tsx';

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

export interface ChthNavbarProps extends NavbarOptions {
  product: 'app' | 'ad' | 'cafe' | 'gym' | 'shop' | 'wtf' | string;
  overlay?: boolean;
  flagBase?: string;
  extra?: ReactNode;
  onNavigate?: (href: string) => void;
  brand?: ChthNavbarBrand;
  links?: ChthNavbarLink[];
}

export function ChthNavbar({
  product,
  overlay = false,
  flagBase = '/chth-flags',
  home = '/',
  leadHref,
  words,
  account,
  extra,
  onNavigate,
  brand,
  links,
}: ChthNavbarProps) {
  const { locale, setLocale } = useLocale();
  const navRef = useRef<HTMLElement>(null);
  const langDetailsRef = useRef<HTMLDetailsElement>(null);

  const nav = navbarModel(locale, product, {
    home,
    leadHref,
    words: words ?? (brand ? [brand.name, brand.status].filter((part): part is string => Boolean(part)) : undefined),
    account: brand && account === undefined ? null : account,
  });
  const theme = themeToggleModel(locale);
  const langMenu = languageMenuModel(locale, { flagBase });

  useEffect(() => {
    if (typeof window !== 'undefined' && navRef.current) {
      window.chthShell?.startNav(navRef.current as unknown as ParentNode);
    }
  }, [locale, product]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (langDetailsRef.current?.open && !langDetailsRef.current.contains(e.target as Node)) {
        langDetailsRef.current.open = false;
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!onNavigate || href.startsWith('#') || href.startsWith('/api/') || /^https?:\/\//.test(href)) return;
    e.preventDefault();
    onNavigate(href);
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
          <details ref={langDetailsRef} className="chth-lang-menu chth-nav__lang">
            <summary
              aria-label={`${langMenu.label}: ${langMenu.current?.label ?? ''}`}
              title={langMenu.label}
            >
              <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: langMenu.globeSvg }} />
              {langMenu.badge && (
                <span className="chth-lang-menu__badge" aria-hidden="true">
                  {langMenu.badge}
                </span>
              )}
            </summary>
            <nav className="chth-lang-menu__list" aria-label={langMenu.label}>
              {langMenu.locales.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  lang={item.code}
                  aria-current={item.current ? 'true' : undefined}
                  onClick={() => {
                    setLocale(item.code);
                    if (langDetailsRef.current) langDetailsRef.current.open = false;
                  }}
                >
                  <span
                    className="chth-lang-menu__check"
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: item.current ? langMenu.checkSvg : '' }}
                  />
                  {item.flagSrc && (
                    <img
                      className="chth-flag"
                      src={item.flagSrc}
                      alt=""
                      width={20}
                      height={15}
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  <span className="chth-lang-menu__name">{item.label}</span>
                  <span className="chth-lang-menu__code" aria-hidden="true">
                    {item.short}
                  </span>
                </button>
              ))}
            </nav>
          </details>

          <button
            type="button"
            className="chth-theme chth-nav__icon"
            data-chth-theme-toggle=""
            aria-label={theme.label}
            title={theme.label}
            aria-pressed="false"
            dangerouslySetInnerHTML={{ __html: theme.iconsSvg }}
          />

          <a
            key={locale}
            className="chth-nav__lead"
            href={nav.leadHref}
            data-chth-type={brand ? undefined : JSON.stringify(nav.words)}
            onClick={(e) => handleLinkClick(e, nav.leadHref)}
          >
            <span className="chth-nav__type">{nav.words[0] ?? 'CHTH'}</span>
            {!brand && <span className="chth-nav__caret" aria-hidden="true" />}
            {brand?.status && (
              <span className={`chth-nav__status${brand.statusOpen ? ' is-open' : ''}`}>
                {brand.status}
              </span>
            )}
          </a>
        </div>

        {brand ? (
          <a
            className="chth-nav__logo"
            href={nav.home}
            aria-label={brand.name}
            onClick={(e) => handleLinkClick(e, nav.home)}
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
            onClick={(e) => handleLinkClick(e, nav.home)}
            dangerouslySetInnerHTML={{ __html: nav.logoSvg }}
          />
        )}

        <div className="chth-nav__end">
          {links && links.length > 0 && (
            <nav className="chth-nav__links" aria-label={brand?.name || nav.homeLabel}>
              {links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className={link.icon ? 'chth-nav__icon' : undefined}
                  aria-label={link.label}
                  title={link.label}
                  aria-current={link.active ? 'page' : undefined}
                  onClick={(e) => handleLinkClick(e, link.href)}
                >
                  {link.icon ?? link.label}
                </a>
              ))}
            </nav>
          )}
          {extra}
          {nav.account && (
            <a
              className="chth-nav__icon"
              href={nav.account.href}
              aria-label={nav.account.label}
              title={nav.account.label}
              onClick={(e) => handleLinkClick(e, nav.account!.href)}
              dangerouslySetInnerHTML={{ __html: nav.userSvg }}
            />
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
  const { locale } = useLocale();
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
        const body = (
          <>
            {item.icon && <span className="chth-tabs__icon" aria-hidden="true">{item.icon}</span>}
            <span className="chth-tabs__label">{item.label}</span>
            {item.badge}
          </>
        );
        if (item.href && !onSelect) {
          return (
            <a
              key={item.id}
              href={item.href}
              data-chth-tab=""
              className={active ? 'is-active' : undefined}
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
            className={active ? 'is-active' : undefined}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect?.(item.id)}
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
  const { locale } = useLocale();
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
