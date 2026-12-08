import type { ReactNode } from 'react';

interface IconProps {
  className?: string;
}

export function VerticalIcon({ vertical, className = '' }: { vertical: string } & IconProps) {
  const icons: Record<string, ReactNode> = {
    cafe: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 10h11v5a5.5 5.5 0 0 1-5.5 5.5A5.5 5.5 0 0 1 5 15v-5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M16 11.5h2a2 2 0 0 1 0 4h-2M4 21h13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8.5 5c0 1.2-1 1.5-1 2.7M12.5 4.2c0 1.2-1 1.5-1 2.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
    gym: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 9v6M6.5 7v10M17.5 7v10M20 9v6M6.5 12h11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
    salon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="7.5" cy="17.5" r="2.75" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="16.5" cy="17.5" r="2.75" stroke="currentColor" strokeWidth="1.6" />
        <path d="M9.4 15.4 18 5M14.6 15.4 6 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
    retail: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 9h14l-1.2 11.5H6.2L5 9Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M8.5 9V7.5a3.5 3.5 0 0 1 7 0V9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
    clinic: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.5 19.5 6.5v5.5c0 4.6-3.2 8-7.5 9.2-4.3-1.2-7.5-4.6-7.5-9.2V6.5L12 3.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M12 9v6M9 12h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
    general: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    ),
  };

  return <span className={`arch-icon ${className}`.trim()}>{icons[vertical] ?? icons.general}</span>;
}

export function ModuleIcon({ moduleId, className = '' }: { moduleId: string } & IconProps) {
  const icons: Record<string, ReactNode> = {
    'cafe-menu': (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4.5" y="4.5" width="10.5" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <path d="M7.5 8.5h4.5M7.5 11.5h4.5M7.5 14.5h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="17" y="10" width="3.5" height="3.5" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
        <path d="M18.75 16v3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
    gym: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="13" r="7" stroke="currentColor" strokeWidth="1.6" />
        <path d="M12 13V9M12 13l3 1.8M9.5 4h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    booking: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="5.5" width="16" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="M4 10h16M8.5 3.5V7M15.5 3.5V7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="m9.5 14.5 2 2 3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    storefront: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 9.5h16l-1.2-4.5H5.2L4 9.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M5.5 9.5v9.5h13V9.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M10 19v-5h4v5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    ),
    inventory: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3.5 19.5 7.75v8.5L12 20.5l-7.5-4.25v-8.5L12 3.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M4.5 7.75 12 12l7.5-4.25M12 12v8.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    ),
    loyalty: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.3l-4.8 2.6.9-5.4-3.9-3.8 5.4-.8L12 4Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    ),
  };

  return <span className={`arch-icon ${className}`.trim()}>{icons[moduleId] ?? icons.storefront}</span>;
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
        <span className="arch-icon">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 3 19 6v5.5c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6l7-3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="m9.5 12 1.8 1.8 3.5-3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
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
        <path d="m52 7 6 5-6 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="byoc-node byoc-node--edge">
        <span className="arch-icon">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M4 8l8 4.5L20 8M12 12.5v8" stroke="currentColor" strokeWidth="1.5" />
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
        <path d="m52 7 6 5-6 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="byoc-node">
        <span className="arch-icon">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
            <ellipse cx="12" cy="12" rx="4" ry="8.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M4 12h16" stroke="currentColor" strokeWidth="1.4" />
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
          <rect x="6" y="10" width="60" height="38" rx="6" className="onb-g-frame" />
          <path d="M6 20h60" className="onb-g-stroke" />
          <rect x="13" y="26" width="14" height="14" rx="2.5" className="onb-g-accent" />
          <rect x="31" y="26" width="14" height="14" rx="2.5" className="onb-g-soft" />
          <rect x="49" y="26" width="10" height="14" rx="2.5" className="onb-g-soft" />
        </svg>
      </div>
    );
  }
  if (step === 2) {
    return (
      <div className="onb-graphic" aria-hidden="true">
        <svg viewBox="0 0 72 54" fill="none">
          <rect x="8" y="8" width="24" height="16" rx="3" className="onb-g-accent" />
          <rect x="38" y="8" width="26" height="16" rx="3" className="onb-g-soft" />
          <rect x="8" y="29" width="24" height="16" rx="3" className="onb-g-soft" />
          <rect x="38" y="29" width="26" height="16" rx="3" className="onb-g-accent" />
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
        <circle cx="36" cy="27" r="21" className="onb-g-pulse" />
      </svg>
    </div>
  );
}
