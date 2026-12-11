import React, { useRef } from 'react';
import { languageMenuModel } from '../chth-kit/language-menu.js';
import { setLocale, useLocale, type Locale } from '../i18n';

/**
 * Kit language switcher for React pages: same model / markup classes as
 * `languageMenuHtml`, with `setLocale` instead of navigation links.
 */
export function LanguageMenu({ className }: { className?: string }) {
  const locale = useLocale();
  const details = useRef<HTMLDetailsElement>(null);
  const model = languageMenuModel(locale);
  const pick = (code: Locale) => {
    setLocale(code);
    if (details.current) details.current.open = false;
  };
  return (
    <details ref={details} className={`chth-lang-menu${className ? ` ${className}` : ''}`}>
      <summary aria-label={`${model.label}: ${model.current?.label ?? ''}`} title={model.label}>
        <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: model.globeSvg }} />
        {model.badge ? <span className="chth-lang-menu__badge" aria-hidden="true">{model.badge}</span> : null}
      </summary>
      <nav className="chth-lang-menu__list" aria-label={model.label}>
        {model.locales.map(item => (
          <button
            key={item.code}
            type="button"
            lang={item.code}
            aria-current={item.current ? 'true' : undefined}
            onClick={() => pick(item.code as Locale)}
          >
            <span className="chth-lang-menu__check" aria-hidden="true" dangerouslySetInnerHTML={{ __html: item.current ? model.checkSvg : '' }} />
            <span className="chth-lang-menu__name">{item.label}</span>
            <span className="chth-lang-menu__code" aria-hidden="true">{item.short}</span>
          </button>
        ))}
      </nav>
    </details>
  );
}
