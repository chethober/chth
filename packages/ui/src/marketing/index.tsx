import React, { useEffect, useRef, useState } from 'react';
import { HeroTabs } from '../heroui.tsx';

export { AdVerticalIcon, ModuleIcon, VerticalIcon } from './icons.tsx';

export function MarketingShell({
  product,
  children,
}: {
  product: 'app' | 'ad';
  children: React.ReactNode;
}) {
  return (
    <div className="chth-mkt" data-chth-product={product}>
      {children}
    </div>
  );
}

export function LandingHero({
  kicker,
  title,
  lede,
  actions,
}: {
  kicker?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="chth-mkt-hero">
      <div className="chth-mkt-wrap">
        {kicker ? <p className="chth-mkt-kicker">{kicker}</p> : null}
        <h1>{title}</h1>
        {lede ? <p className="chth-mkt-lede">{lede}</p> : null}
        {actions ? <div className="chth-mkt-actions">{actions}</div> : null}
      </div>
    </section>
  );
}

export function LandingCheckIcon() {
  return (
    <svg className="ld-check-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m6.5 10.2 2.3 2.3 4.8-5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LandingHeroSection({
  line1,
  line2,
  lede,
  control,
  actions,
  logoStrip,
}: {
  line1: React.ReactNode;
  line2?: React.ReactNode;
  lede?: React.ReactNode;
  control?: React.ReactNode;
  actions?: React.ReactNode;
  logoStrip?: React.ReactNode;
}) {
  return (
    <>
      <section className="ld-hero">
        <div className="ld-hero__wash" aria-hidden="true" />
        <div className="chth-wrap ld-hero__inner">
          <h1 className="ld-hero__title">
            <span className="ld-hero__line1">{line1}</span>
            {line2 ? <span className="ld-hero__line2">{line2}</span> : null}
          </h1>
          {lede ? <p className="ld-hero__lede">{lede}</p> : null}
          {control}
          {actions ? <div className="ld-hero__actions">{actions}</div> : null}
        </div>
      </section>
      {logoStrip ? (
        <div className="ld-logo-strip">
          <div className="chth-wrap ld-logo-strip__row" dir="ltr">
            {logoStrip}
          </div>
        </div>
      ) : null}
    </>
  );
}

export interface LandingTabOption<K extends string> {
  id: K;
  label: string;
}

export function LandingTabbedDemo<K extends string>({
  id,
  ariaLabel,
  tabs,
  activeTab,
  onTabChange,
  copy,
  preview,
}: {
  id?: string;
  ariaLabel: string;
  tabs: readonly LandingTabOption<K>[];
  activeTab: K;
  onTabChange: (tab: K) => void;
  copy: React.ReactNode;
  preview: React.ReactNode;
}) {
  return (
    <section className="ld-section" id={id}>
      <div className="chth-wrap">
        <HeroTabs
          selectedKey={activeTab}
          onSelectionChange={(key) => onTabChange(String(key) as K)}
          className="ld-tabs-root"
        >
          <div className="ld-tabs-wrap">
            <div className="seg-scroll">
              <HeroTabs.List aria-label={ariaLabel} className="ld-tabs">
                {tabs.map((tab) => {
                  const active = tab.id === activeTab;
                  return (
                    <HeroTabs.Tab
                      key={tab.id}
                      id={tab.id}
                      className={`ld-tab${active ? ' ld-tab--active' : ''}`}
                    >
                      {active ? <span className="ld-tab__dot" aria-hidden="true" /> : null}
                      <span>{tab.label}</span>
                    </HeroTabs.Tab>
                  );
                })}
              </HeroTabs.List>
            </div>
          </div>
          {tabs.map((tab) => (
            <HeroTabs.Panel key={tab.id} id={tab.id} className="ld-tab-panel">
              {tab.id === activeTab ? (
                <div className="ld-split">
                  <div className="ld-split__copy">{copy}</div>
                  {preview}
                </div>
              ) : null}
            </HeroTabs.Panel>
          ))}
        </HeroTabs>
      </div>
    </section>
  );
}

export function LandingPreviewWindow({
  ariaLabel,
  domain,
  badge,
  children,
}: {
  ariaLabel: string;
  domain: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <figure className="ld-white-panel" aria-label={ariaLabel}>
      <div className="ld-wp-head">
        <div className="ld-wp-domain">
          <span className="ld-wp-live" aria-hidden="true" />
          <span dir="ltr">{domain}</span>
        </div>
        {badge ? (
          <span className="ld-wp-badge" dir="ltr">
            {badge}
          </span>
        ) : null}
      </div>
      {children}
    </figure>
  );
}

export function LandingCodeBlock<K extends string>({
  ariaLabel = 'Code examples',
  tabs,
  activeTab,
  onTabChange,
  copyText,
  copyLabel,
  copiedLabel,
  children,
}: {
  ariaLabel?: string;
  tabs: readonly LandingTabOption<K>[];
  activeTab: K;
  onTabChange: (tab: K) => void;
  copyText: string;
  copyLabel: string;
  copiedLabel: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(copyText).catch(() => {});
    }
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="ld-code-panel">
      <HeroTabs
        selectedKey={activeTab}
        onSelectionChange={(key) => onTabChange(String(key) as K)}
        className="ld-code-root"
      >
        <div className="ld-code-bar">
          <HeroTabs.List aria-label={ariaLabel} className="ld-code-tabs">
            {tabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <HeroTabs.Tab
                  key={tab.id}
                  id={tab.id}
                  className={`ld-code-tab${active ? ' ld-code-tab--active' : ''}`}
                >
                  {tab.label}
                </HeroTabs.Tab>
              );
            })}
          </HeroTabs.List>
          <button type="button" className="ld-copy-btn" onClick={handleCopy} data-copied={copied ? 'true' : undefined}>
            {copied ? copiedLabel : copyLabel}
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {copied ? copiedLabel : ''}
          </span>
        </div>
        {tabs.map((tab) => (
          <HeroTabs.Panel key={tab.id} id={tab.id} className="ld-code-panel-body">
            {tab.id === activeTab ? (
              <pre className="ld-code-pre" dir="ltr">
                <code>{children}</code>
              </pre>
            ) : null}
          </HeroTabs.Panel>
        ))}
      </HeroTabs>
    </div>
  );
}

export function LandingCardGrid({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`ld-card-grid ${className}`.trim()}>{children}</div>;
}

type LandingCardProps =
  | {
      as: 'a';
      href: string;
      target?: string;
      rel?: string;
      selected?: boolean;
      className?: string;
      children: React.ReactNode;
    }
  | {
      as: 'button';
      onClick?: () => void;
      'aria-pressed'?: boolean;
      selected?: boolean;
      className?: string;
      children: React.ReactNode;
    }
  | {
      as?: 'div';
      selected?: boolean;
      className?: string;
      children: React.ReactNode;
    };

export function LandingCard(props: LandingCardProps) {
  const cls = `ld-card${props.selected ? ' ld-card--selected' : ''}${props.className ? ` ${props.className}` : ''}`;
  if (props.as === 'a') {
    return (
      <a href={props.href} target={props.target} rel={props.rel} className={cls}>
        {props.children}
      </a>
    );
  }
  if (props.as === 'button') {
    return (
      <button type="button" onClick={props.onClick} aria-pressed={props['aria-pressed']} className={cls}>
        {props.children}
      </button>
    );
  }
  return <div className={`${cls} ld-card--static`}>{props.children}</div>;
}

export function FeatureGrid({
  items,
}: {
  items: { title: React.ReactNode; body: React.ReactNode }[];
}) {
  return (
    <section className="chth-mkt-wrap chth-mkt-grid">
      {items.map((item, index) => (
        <article className="chth-mkt-card" key={index}>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </article>
      ))}
    </section>
  );
}

export function StepsRow({
  steps,
}: {
  steps: { title: React.ReactNode; body: React.ReactNode }[];
}) {
  return (
    <section className="chth-mkt-wrap chth-mkt-steps">
      {steps.map((step, index) => (
        <article className="chth-mkt-step" key={index}>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </article>
      ))}
    </section>
  );
}

export function MetricStrip({
  metrics,
}: {
  metrics: { label: React.ReactNode; value: React.ReactNode }[];
}) {
  return (
    <section className="chth-mkt-wrap chth-mkt-metrics">
      {metrics.map((metric, index) => (
        <div className="chth-mkt-metric" key={index}>
          <strong>{metric.value}</strong>
          <span>{metric.label}</span>
        </div>
      ))}
    </section>
  );
}

export function FaqAccordion({
  items,
}: {
  items: { q: React.ReactNode; a: React.ReactNode }[];
}) {
  return (
    <section className="chth-mkt-wrap chth-mkt-faq">
      {items.map((item, index) => (
        <details key={index}>
          <summary>{item.q}</summary>
          <p>{item.a}</p>
        </details>
      ))}
    </section>
  );
}

export function CtaBand({
  title,
  body,
  actions,
}: {
  title: React.ReactNode;
  body?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="chth-mkt-wrap chth-mkt-cta">
      <h2>{title}</h2>
      {body ? <p>{body}</p> : null}
      {actions}
    </section>
  );
}
