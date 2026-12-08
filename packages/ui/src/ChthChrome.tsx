import React, { useEffect, useRef, type ReactNode } from 'react';
import {
  cookieNoticeModel,
  navbarModel,
  themeToggleModel,
  toast,
  type NavbarOptions,
} from '@chth/kit/shell';
import { footerModel, type FooterOptions } from '@chth/kit/footer';
import { languageMenuModel } from '@chth/kit/language-menu';
import { useLocale } from './i18n.tsx';

export { toast };

export interface ChthNavbarProps extends NavbarOptions {
  product: 'app' | 'ad' | 'cafe' | 'gym' | 'shop' | 'wtf' | string;
  overlay?: boolean;
  flagBase?: string;
  extra?: ReactNode;
  onNavigate?: (href: string) => void;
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
}: ChthNavbarProps) {
  const { locale, setLocale } = useLocale();
  const navRef = useRef<HTMLElement>(null);
  const langDetailsRef = useRef<HTMLDetailsElement>(null);

  const nav = navbarModel(locale, product, { home, leadHref, words, account });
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
    if (!onNavigate || href.startsWith('#') || /^https?:\/\//.test(href)) return;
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
            data-chth-type={JSON.stringify(nav.words)}
            onClick={(e) => handleLinkClick(e, nav.leadHref)}
          >
            <span className="chth-nav__type">{nav.words[0] ?? 'CHTH'}</span>
            <span className="chth-nav__caret" aria-hidden="true" />
          </a>
        </div>

        <a
          className="chth-nav__logo"
          href={nav.home}
          aria-label={nav.homeLabel}
          onClick={(e) => handleLinkClick(e, nav.home)}
          dangerouslySetInnerHTML={{ __html: nav.logoSvg }}
        />

        <div className="chth-nav__end">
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

export function ChthFooter({
  product,
  links,
  legal,
}: FooterOptions & { product: string }) {
  const { locale } = useLocale();
  const model = footerModel(locale, product, { links, legal });

  return (
    <footer className="chth-footer" data-chth-footer="">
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
