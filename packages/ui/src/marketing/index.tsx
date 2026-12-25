import React from 'react';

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
