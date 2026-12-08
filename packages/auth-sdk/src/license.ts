import type {
  LicenseEvaluation,
  LicenseJwtPayload,
  ModuleId,
} from '@chth/types';
import { JwksCache } from './jwks.ts';
import { verifyEdDsaJwt, type PublicEdJwk } from './jwt.ts';

export interface EvaluateLicenseOptions {
  keys?: readonly PublicEdJwk[];
  jwksCache?: JwksCache;
  issuer?: string;
  tenantId?: string;
  nowMs?: number;
  renewBaseUrl?: string;
}

export async function evaluateLicense(
  token: string | undefined | null,
  opts: EvaluateLicenseOptions = {},
): Promise<LicenseEvaluation> {
  if (!token || !token.trim()) {
    return {
      state: 'missing',
      payload: null,
      error: 'No LICENSE_JWT configured on this tenant node.',
      renewUrl: opts.renewBaseUrl || 'https://chth.app/dashboard',
    };
  }

  let keys = opts.keys ?? (opts.jwksCache ? await opts.jwksCache.getKeys(false) : []);
  let res = await verifyEdDsaJwt<LicenseJwtPayload>(token, {
    keys,
    issuer: opts.issuer,
    typ: 'chth-license+jwt',
    nowMs: opts.nowMs,
    ignoreExpiration: true,
  });

  if (!res.ok && res.error === 'signature' && opts.jwksCache) {
    keys = await opts.jwksCache.getKeys(true);
    res = await verifyEdDsaJwt<LicenseJwtPayload>(token, {
      keys,
      issuer: opts.issuer,
      typ: 'chth-license+jwt',
      nowMs: opts.nowMs,
      ignoreExpiration: true,
    });
  }

  if (!res.ok) {
    return {
      state: 'invalid',
      payload: null,
      error: `Invalid license signature or format (${res.error}).`,
      renewUrl: opts.renewBaseUrl || 'https://chth.app/dashboard',
    };
  }

  const payload = res.claims;
  if (opts.tenantId && payload.tenant_id !== opts.tenantId) {
    return {
      state: 'invalid',
      payload: null,
      error: 'License tenant_id mismatch.',
      renewUrl: opts.renewBaseUrl || 'https://chth.app/dashboard',
    };
  }

  const nowSec = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  const effectiveExp = typeof payload.grace_until === 'number' && payload.grace_until > payload.exp
    ? payload.grace_until
    : payload.exp;

  const renewUrl = `${(opts.renewBaseUrl || 'https://chth.app/dashboard').replace(/\/$/, '')}?renew=${encodeURIComponent(payload.tenant_id)}`;

  if (nowSec > effectiveExp) {
    return {
      state: 'expired_readonly',
      payload,
      error: 'License has expired. Paid modules are in read-only mode until renewed.',
      renewUrl,
    };
  }

  return {
    state: 'active',
    payload,
    renewUrl,
  };
}

export interface ModuleAccessResult {
  allowed: boolean;
  readOnly: boolean;
  statusCode: 200 | 402 | 403;
  errorCode?: 'module_not_licensed' | 'license_expired_readonly' | 'license_invalid';
  message?: string;
}

const SAFE_READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function canAccessModule(
  evaluation: LicenseEvaluation,
  moduleId: ModuleId,
  method = 'GET',
): ModuleAccessResult {
  const upperMethod = method.toUpperCase();

  if (evaluation.state === 'invalid' || evaluation.state === 'missing' || !evaluation.payload) {
    return {
      allowed: false,
      readOnly: false,
      statusCode: 403,
      errorCode: 'license_invalid',
      message: evaluation.error || `Valid license required for module '${moduleId}'.`,
    };
  }

  const modules = Array.isArray(evaluation.payload.modules) ? evaluation.payload.modules : [];
  if (!modules.includes(moduleId)) {
    return {
      allowed: false,
      readOnly: false,
      statusCode: 403,
      errorCode: 'module_not_licensed',
      message: `Module '${moduleId}' is not included in the active license.`,
    };
  }

  if (evaluation.state === 'expired_readonly') {
    if (SAFE_READ_METHODS.has(upperMethod)) {
      return {
        allowed: true,
        readOnly: true,
        statusCode: 200,
      };
    }
    return {
      allowed: false,
      readOnly: true,
      statusCode: 402,
      errorCode: 'license_expired_readonly',
      message: `License expired: module '${moduleId}' is currently read-only. Renew in CHTH App to re-enable writes.`,
    };
  }

  return {
    allowed: true,
    readOnly: false,
    statusCode: 200,
  };
}
