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
  };

  return <span className={`ad-arch-icon ${className}`.trim()}>{icons[vertical]}</span>;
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
        <svg viewBox="0 0 120 64" fill="none" className="ad-wf-svg">
          <rect x="4" y="4" width="112" height="56" rx="5" className="ad-wf-frame" />
          <rect x="12" y="13" width="44" height="7" rx="2" className="ad-wf-block" />
          <rect x="12" y="26" width="96" height="10" rx="2" className="ad-wf-block" />
          <rect x="12" y="42" width="72" height="8" rx="2" className="ad-wf-block" />
        </svg>
      </div>

      <div className="ad-wf-card">
        <div className="ad-wf-bar">
          <code dir="ltr">/desk</code>
          <span className="ad-wf-badge">{labels.noAds}</span>
        </div>
        <svg viewBox="0 0 120 64" fill="none" className="ad-wf-svg">
          <rect x="4" y="4" width="112" height="56" rx="5" className="ad-wf-frame" />
          <rect x="12" y="13" width="28" height="38" rx="3" className="ad-wf-block" />
          <rect x="46" y="13" width="28" height="38" rx="3" className="ad-wf-block" />
          <rect x="80" y="13" width="28" height="38" rx="3" className="ad-wf-block" />
        </svg>
      </div>

      <div className="ad-wf-card ad-wf-card--active">
        <div className="ad-wf-bar">
          <code dir="ltr">/admin</code>
          <span className="ad-wf-badge ad-wf-badge--accent">{labels.partnerSlot}</span>
        </div>
        <svg viewBox="0 0 120 64" fill="none" className="ad-wf-svg">
          <rect x="4" y="4" width="112" height="56" rx="5" className="ad-wf-frame" />
          <rect x="12" y="12" width="56" height="11" rx="2" className="ad-wf-block" />
          <rect x="12" y="29" width="96" height="22" rx="3" className="ad-wf-slot" />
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
        <path d="m31 5 6 5-6 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="ad-pipe-node">
        <strong>{labels.hmacTitle}</strong>
        <span>{labels.hmacSub}</span>
      </div>
      <svg className="ad-pipe-wire" viewBox="0 0 42 20" fill="none" aria-hidden="true">
        <path d="M2 10h34" className="ad-pipe-track" />
        <path d="M2 10h34" className="ad-pipe-dash" />
        <path d="m31 5 6 5-6 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div className="ad-pipe-node ad-pipe-node--guard">
        <strong>{labels.kvTitle}</strong>
        <span>{labels.kvSub}</span>
      </div>
    </div>
  );
}
