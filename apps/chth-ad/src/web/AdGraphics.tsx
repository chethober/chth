export { AdVerticalIcon } from '@chth/ui';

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
