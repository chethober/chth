import React, { createContext, useContext } from 'react';
import type { LicenseEvaluation, ModuleId } from '@chth/types';

const DEFAULT_EVAL: LicenseEvaluation = {
  state: 'missing',
  payload: null,
};

const LicenseContext = createContext<LicenseEvaluation>(DEFAULT_EVAL);

export function LicenseProvider({
  evaluation,
  children,
}: {
  evaluation: LicenseEvaluation;
  children: React.ReactNode;
}) {
  return <LicenseContext.Provider value={evaluation}>{children}</LicenseContext.Provider>;
}

export function useLicense() {
  const evaluation = useContext(LicenseContext);
  const modules = evaluation.payload?.modules ?? [];
  const isExpiredReadOnly = evaluation.state === 'expired_readonly';
  const hasModule = (moduleId: ModuleId) =>
    (evaluation.state === 'active' || evaluation.state === 'expired_readonly') &&
    modules.includes(moduleId);

  return {
    evaluation,
    state: evaluation.state,
    modules,
    vertical: evaluation.payload?.vertical ?? 'general',
    tier: evaluation.payload?.tier ?? 'free',
    isExpiredReadOnly,
    hasModule,
    canWriteModule: (moduleId: ModuleId) => evaluation.state === 'active' && modules.includes(moduleId),
    renewUrl: evaluation.renewUrl || 'https://chth.app/dashboard',
  };
}

export function ModuleGate({
  module,
  children,
  fallback = null,
}: {
  module: ModuleId;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { hasModule } = useLicense();
  if (!hasModule(module)) return <>{fallback}</>;
  return <>{children}</>;
}

export function LicenseExpiryBanner() {
  const { isExpiredReadOnly, renewUrl } = useLicense();
  if (!isExpiredReadOnly) return null;

  return (
    <div
      role="status"
      className="chth-notice"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '12px 16px',
        borderRadius: 'var(--chth-radius-md, 10px)',
        background: 'var(--chth-warning-soft, rgba(245, 158, 11, 0.16))',
        border: '1px solid var(--chth-warning, #f59e0b)',
        color: 'var(--chth-ink, inherit)',
        marginBottom: '16px',
      }}
    >
      <div style={{ fontSize: '14px', lineHeight: 1.4 }}>
        <strong>License expired (read-only mode for paid modules):</strong> Core POS, catalog, and accounting remain active. Renew your subscription to re-enable module edits.
      </div>
      <a
        href={renewUrl}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          padding: '8px 14px',
          borderRadius: 'var(--chth-radius-sm, 8px)',
          background: 'var(--chth-warning, #f59e0b)',
          color: '#111827',
          fontWeight: 600,
          fontSize: '13px',
          textDecoration: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        Renew License
      </a>
    </div>
  );
}
