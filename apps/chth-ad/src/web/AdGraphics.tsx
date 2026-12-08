import type { ReactNode } from 'react';

export function AdVerticalIcon({
  vertical,
  className = '',
}: {
  vertical: 'cafe' | 'gym' | 'salon' | 'retail';
  className?: string;
}) {
  const icons: Record<'cafe' | 'gym' | 'salon' | 'retail', ReactNode> = {
    cafe: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M7 13h14v7a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-7Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M21 15h2.5a2.5 2.5 0 0 1 0 5H21M5 27.5h18" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <path d="M11 6.5c0 1.4-1.4 2-1.4 3.4M16 5.5c0 1.4-1.4 2-1.4 3.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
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
        <circle cx="9.5" cy="22.5" r="3.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="22.5" cy="22.5" r="3.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
        <path d="M11.8 19.8 23.5 6.5M20.2 19.8 8.5 6.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    ),
    retail: (
      <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M6.5 11.5h19l-1.5 15h-16l-1.5-15Z"
          fill="currentColor"
          fillOpacity="0.15"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path d="M11.5 11.5V9.5a4.5 4.5 0 0 1 9 0v2M12 17.5h8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    ),
  };

  return <span className={`ad-icon-emblem ${className}`.trim()}>{icons[vertical]}</span>;
}

export function SurfaceWireframeGraphic({
  labels,
}: {
  labels: {
    noAds: string;
    partnerSlot: string;
  };
}) {
  return (
    <div className="ad-wireframes" aria-hidden="true">
      <div className="ad-wf-card">
        <div className="ad-wf-bar">
          <code dir="ltr">/</code>
          <span className="ad-wf-badge">{labels.noAds}</span>
        </div>
        <svg viewBox="0 0 120 68" fill="none" className="ad-wf-svg">
          <rect x="6" y="8" width="108" height="52" rx="6" className="ad-wf-frame" />
          <rect x="14" y="16" width="44" height="8" rx="2" className="ad-wf-block" />
          <rect x="14" y="30" width="92" height="10" rx="2" className="ad-wf-block" />
          <rect x="14" y="45" width="70" height="8" rx="2" className="ad-wf-block" />
        </svg>
      </div>

      <div className="ad-wf-card">
        <div className="ad-wf-bar">
          <code dir="ltr">/desk</code>
          <span className="ad-wf-badge">{labels.noAds}</span>
        </div>
        <svg viewBox="0 0 120 68" fill="none" className="ad-wf-svg">
          <rect x="6" y="8" width="108" height="52" rx="6" className="ad-wf-frame" />
          <rect x="14" y="16" width="28" height="36" rx="3" className="ad-wf-block" />
          <rect x="46" y="16" width="28" height="36" rx="3" className="ad-wf-block" />
          <rect x="78" y="16" width="28" height="36" rx="3" className="ad-wf-block" />
        </svg>
      </div>

      <div className="ad-wf-card ad-wf-card--active">
        <div className="ad-wf-bar">
          <code dir="ltr">/admin</code>
          <span className="ad-wf-badge ad-wf-badge--accent">{labels.partnerSlot}</span>
        </div>
        <svg viewBox="0 0 120 68" fill="none" className="ad-wf-svg">
          <rect x="6" y="8" width="108" height="52" rx="6" className="ad-wf-frame" />
          <rect x="14" y="16" width="60" height="12" rx="2" className="ad-wf-block" />
          <rect x="14" y="33" width="92" height="20" rx="3" className="ad-wf-slot" />
        </svg>
      </div>
    </div>
  );
}

export function FraudPipelineGraphic({
  labels,
}: {
  labels: {
    serveTitle: string;
    serveSub: string;
    hmacTitle: string;
    hmacSub: string;
    kvTitle: string;
    kvSub: string;
  };
}) {
  return (
    <div className="ad-pipeline">
      <div className="ad-pipe-node">
        <strong dir="ltr">{labels.serveTitle}</strong>
        <span>{labels.serveSub}</span>
      </div>
      <svg className="ad-pipe-wire" viewBox="0 0 42 20" fill="none" aria-hidden="true">
        <path d="M2 10h34" className="ad-pipe-track" />
        <path d="M2 10h34" className="ad-pipe-dash" />
        <path d="m31 5 6 5-6 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="ad-pipe-node">
        <strong>{labels.hmacTitle}</strong>
        <span>{labels.hmacSub}</span>
      </div>
      <svg className="ad-pipe-wire" viewBox="0 0 42 20" fill="none" aria-hidden="true">
        <path d="M2 10h34" className="ad-pipe-track" />
        <path d="M2 10h34" className="ad-pipe-dash" />
        <path d="m31 5 6 5-6 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="ad-pipe-node ad-pipe-node--guard">
        <strong>{labels.kvTitle}</strong>
        <span>{labels.kvSub}</span>
      </div>
    </div>
  );
}
