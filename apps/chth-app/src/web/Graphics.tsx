export { ModuleIcon, VerticalIcon } from '@chth/ui';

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
