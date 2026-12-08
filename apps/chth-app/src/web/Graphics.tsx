import type { ReactNode } from 'react';

interface IconProps {
  className?: string;
}

export function VerticalIcon({ vertical, className = '' }: { vertical: string } & IconProps) {
  const icons: Record<string, ReactNode> = {
    cafe: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M7 13h14v7a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-7Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M21 15h2.5a2.5 2.5 0 0 1 0 5H21"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M5 27.5h18M11 6.5c0 1.5-1.5 2-1.5 3.5M16 5.5c0 1.5-1.5 2-1.5 3.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
    ),
    gym: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="4" y="11" width="3.5" height="10" rx="1.5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" />
        <rect x="7.5" y="9" width="3.5" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
        <rect x="21" y="9" width="3.5" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
        <rect x="24.5" y="11" width="3.5" height="10" rx="1.5" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" />
        <path d="M11 16h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
    salon: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <circle cx="9.5" cy="22.5" r="3.5" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="22.5" cy="22.5" r="3.5" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.75" />
        <path
          d="M11.8 19.8 23.5 6.5M20.2 19.8 8.5 6.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M16 5v3M14.5 6.5h3"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    ),
    retail: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M6.5 11.5h19l-1.5 15h-16l-1.5-15Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M11.5 11.5V9.5a4.5 4.5 0 0 1 9 0v2"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path d="M12 17.5h8M12 21.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
    clinic: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M16 4.5 26 8.5v7c0 6.2-4.2 10.6-10 12.2C10.2 26.1 6 21.7 6 15.5v-7l10-4Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M16 11.5v8M12 15.5h8"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    ),
    general: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="5" y="5" width="9" height="9" rx="2.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
        <rect x="18" y="5" width="9" height="9" rx="2.5" stroke="currentColor" strokeWidth="1.75" />
        <rect x="5" y="18" width="9" height="9" rx="2.5" stroke="currentColor" strokeWidth="1.75" />
        <rect x="18" y="18" width="9" height="9" rx="2.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    ),
  };

  return (
    <span className={`icon-emblem ${className}`.trim()}>
      {icons[vertical] ?? icons.general}
    </span>
  );
}

export function ModuleIcon({ moduleId, className = '' }: { moduleId: string } & IconProps) {
  const icons: Record<string, ReactNode> = {
    'cafe-menu': (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="5.5" y="6" width="14" height="20" rx="2.5" fill="currentColor" fillOpacity="0.13" stroke="currentColor" strokeWidth="1.75" />
        <path d="M9.5 11.5h6M9.5 15.5h6M9.5 19.5h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <rect x="21.5" y="12" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.6" />
        <path d="M24 20v6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    ),
    gym: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <circle cx="16" cy="17" r="9.5" fill="currentColor" fillOpacity="0.13" stroke="currentColor" strokeWidth="1.75" />
        <path d="M16 17V11.5M16 17l4 2.5M13 5.5h6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    booking: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="5" y="7.5" width="22" height="19" rx="3" fill="currentColor" fillOpacity="0.13" stroke="currentColor" strokeWidth="1.75" />
        <path d="M5 13.5h22M11 5v4.5M21 5v4.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="m12 19.5 2.5 2.5 5.5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    storefront: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M5.5 12.5h21l-1.5-6h-18l-1.5 6Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M7 12.5v13h18v-13"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <rect x="13" y="18" width="6" height="7.5" rx="1" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    ),
    inventory: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M16 5 26.5 10.5v11L16 27 5.5 21.5v-11L16 5Z"
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M5.5 10.5 16 16l10.5-5.5M16 16v11" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      </svg>
    ),
    loyalty: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="m16 5 3.3 6.7 7.4 1.1-5.3 5.2 1.2 7.4L16 21.9l-6.6 3.5 1.2-7.4-5.3-5.2 7.4-1.1L16 5Z"
          fill="currentColor"
          fillOpacity="0.15"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    ),
  };

  return (
    <span className={`icon-emblem ${className}`.trim()}>
      {icons[moduleId] ?? icons.storefront}
    </span>
  );
}

export function KdsOrderBoard({
  labels,
}: {
  labels: {
    queued: string;
    preparing: string;
    ready: string;
    itemOne: string;
    itemTwo: string;
    itemThree: string;
  };
}) {
  return (
    <div className="kds-board" aria-hidden="true">
      <div className="kds-col">
        <div className="kds-col-head">
          <span className="kds-dot kds-dot--queue" />
          <span>{labels.queued}</span>
        </div>
        <div className="kds-ticket">
          <div className="kds-ticket-top">
            <strong>T4</strong>
            <span>01:12</span>
          </div>
          <div className="kds-ticket-item">{labels.itemOne}</div>
        </div>
      </div>

      <div className="kds-col">
        <div className="kds-col-head">
          <span className="kds-dot kds-dot--prep" />
          <span>{labels.preparing}</span>
        </div>
        <div className="kds-ticket kds-ticket--active">
          <div className="kds-ticket-top">
            <strong>T2</strong>
            <span>00:44</span>
          </div>
          <div className="kds-ticket-item">{labels.itemTwo}</div>
        </div>
      </div>

      <div className="kds-col">
        <div className="kds-col-head">
          <span className="kds-dot kds-dot--ready" />
          <span>{labels.ready}</span>
        </div>
        <div className="kds-ticket kds-ticket--done">
          <div className="kds-ticket-top">
            <strong>#108</strong>
            <span>OK</span>
          </div>
          <div className="kds-ticket-item">{labels.itemThree}</div>
        </div>
      </div>
    </div>
  );
}

export function SalesSparklineSvg({
  todayLabel,
  deltaLabel,
  revenueLabel,
}: {
  todayLabel: string;
  deltaLabel: string;
  revenueLabel: string;
}) {
  const bars = [26, 38, 32, 49, 44, 62, 74];
  return (
    <div className="spark-widget">
      <div className="spark-head">
        <span className="spark-title">{todayLabel}</span>
        <strong className="spark-metric">{revenueLabel}</strong>
        <span className="spark-delta">{deltaLabel}</span>
      </div>
      <svg className="spark-svg" viewBox="0 0 260 88" fill="none" aria-hidden="true">
        <line x1="8" y1="22" x2="252" y2="22" className="spark-grid" />
        <line x1="8" y1="50" x2="252" y2="50" className="spark-grid" />
        <line x1="8" y1="78" x2="252" y2="78" className="spark-grid" />
        {bars.map((h, i) => {
          const x = 16 + i * 34;
          const y = 78 - h;
          return (
            <rect
              key={x}
              x={x}
              y={y}
              width="16"
              height={h}
              rx="4"
              className="spark-bar"
              style={{ animationDelay: `${i * 75}ms` }}
            />
          );
        })}
        <path
          d="M24 54 C 58 42, 92 48, 126 30 S 194 24, 228 11"
          className="spark-line"
        />
        <circle cx="228" cy="11" r="4.5" className="spark-dot" />
      </svg>
    </div>
  );
}

export function ByocWireSvg({
  nodes,
}: {
  nodes: {
    identityTitle: string;
    identitySub: string;
    edgeTitle: string;
    edgeSub: string;
    domainTitle: string;
    domainSub: string;
  };
}) {
  return (
    <div className="byoc-diagram">
      <div className="byoc-node">
        <span className="icon-emblem icon-emblem--sm">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 3 19 6v5.5c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6l7-3Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
            <path d="m9.5 12 1.8 1.8 3.5-3.8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div>
          <strong>{nodes.identityTitle}</strong>
          <span>{nodes.identitySub}</span>
        </div>
      </div>

      <svg className="byoc-wire" viewBox="0 0 64 24" fill="none" aria-hidden="true">
        <path d="M2 12h56" className="byoc-wire-track" />
        <path d="M2 12h56" className="byoc-wire-dash" />
        <path d="m52 7 6 5-6 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="byoc-node byoc-node--edge">
        <span className="icon-emblem icon-emblem--sm">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
            <path d="M4 8l8 4.5L20 8M12 12.5v8" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </span>
        <div>
          <strong>{nodes.edgeTitle}</strong>
          <span>{nodes.edgeSub}</span>
        </div>
      </div>

      <svg className="byoc-wire" viewBox="0 0 64 24" fill="none" aria-hidden="true">
        <path d="M2 12h56" className="byoc-wire-track" />
        <path d="M2 12h56" className="byoc-wire-dash" />
        <path d="m52 7 6 5-6 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="byoc-node">
        <span className="icon-emblem icon-emblem--sm">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.75" />
            <ellipse cx="12" cy="12" rx="4" ry="8.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M4 12h16" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </span>
        <div>
          <strong>{nodes.domainTitle}</strong>
          <span>{nodes.domainSub}</span>
        </div>
      </div>
    </div>
  );
}

export function OnboardingStepGraphic({ step }: { step: 1 | 2 | 3 }) {
  if (step === 1) {
    return (
      <div className="onb-graphic" aria-hidden="true">
        <svg viewBox="0 0 72 54" fill="none">
          <rect x="6" y="10" width="60" height="38" rx="7" className="onb-g-frame" />
          <path d="M6 20h60" className="onb-g-stroke" />
          <rect x="13" y="26" width="14" height="14" rx="3" className="onb-g-accent" />
          <rect x="31" y="26" width="14" height="14" rx="3" className="onb-g-soft" />
          <rect x="49" y="26" width="10" height="14" rx="3" className="onb-g-soft" />
          <circle cx="14" cy="15" r="2" fill="currentColor" opacity="0.45" />
          <circle cx="21" cy="15" r="2" fill="currentColor" opacity="0.45" />
        </svg>
      </div>
    );
  }
  if (step === 2) {
    return (
      <div className="onb-graphic" aria-hidden="true">
        <svg viewBox="0 0 72 54" fill="none">
          <rect x="8" y="8" width="24" height="16" rx="4" className="onb-g-accent" />
          <rect x="38" y="8" width="26" height="16" rx="4" className="onb-g-soft" />
          <rect x="8" y="29" width="24" height="16" rx="4" className="onb-g-soft" />
          <rect x="38" y="29" width="26" height="16" rx="4" className="onb-g-accent" />
          <path d="M32 16h6M32 37h6M20 24v5M51 24v5" className="onb-g-dash" />
        </svg>
      </div>
    );
  }
  return (
    <div className="onb-graphic" aria-hidden="true">
      <svg viewBox="0 0 72 54" fill="none">
        <path d="M36 9 54 18v18L36 45 18 36V18L36 9Z" className="onb-g-accent" />
        <path d="M18 18 36 27 54 18M36 27v18" className="onb-g-stroke" />
        <circle cx="36" cy="27" r="22" className="onb-g-pulse" />
      </svg>
    </div>
  );
}
