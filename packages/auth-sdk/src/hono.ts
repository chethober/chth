import type { Context, MiddlewareHandler } from 'hono';
import type { LicenseEvaluation, ModuleId } from '@chth/types';
import { JwksCache } from './jwks.ts';
import type { PublicEdJwk } from './jwt.ts';
import { canAccessModule, evaluateLicense } from './license.ts';

export interface LicenseEnvBindings {
  LICENSE_JWT?: string;
  CHTH_JWKS_URL?: string;
  CHTH_ID_ORIGIN?: string;
  TENANT_ID?: string;
  KV?: KVNamespace;
}

export interface LicenseVariables {
  license: LicenseEvaluation;
}

export interface LicenseMiddlewareOptions {
  pinnedKeys?: readonly PublicEdJwk[];
  issuer?: string;
  renewBaseUrl?: string;
}

export function licenseMiddleware<E extends { Bindings: LicenseEnvBindings; Variables: Partial<LicenseVariables> }>(
  opts: LicenseMiddlewareOptions = {},
): MiddlewareHandler<E> {
  const caches = new Map<string, JwksCache>();

  return async (c, next) => {
    const jwksUrl = c.env?.CHTH_JWKS_URL || `${(c.env?.CHTH_ID_ORIGIN || 'https://id.chth.me').replace(/\/$/, '')}/.well-known/jwks.json`;
    let cache = caches.get(jwksUrl);
    if (!cache) {
      cache = new JwksCache({
        jwksUrl,
        pinnedKeys: opts.pinnedKeys,
        kv: c.env?.KV,
      });
      caches.set(jwksUrl, cache);
    }

    const evaluation = await evaluateLicense(c.env?.LICENSE_JWT, {
      jwksCache: cache,
      issuer: opts.issuer,
      tenantId: c.env?.TENANT_ID,
      renewBaseUrl: opts.renewBaseUrl,
    });

    c.set('license', evaluation);
    if (evaluation.state === 'expired_readonly') {
      c.header('X-CHTH-License-Status', 'expired-readonly');
    } else if (evaluation.state === 'active') {
      c.header('X-CHTH-License-Status', 'active');
    } else {
      c.header('X-CHTH-License-Status', evaluation.state);
    }

    await next();
  };
}

export function requireModule<E extends { Bindings: LicenseEnvBindings; Variables: Partial<LicenseVariables> }>(
  moduleId: ModuleId,
): MiddlewareHandler<E> {
  return async (c, next) => {
    const evaluation: LicenseEvaluation = (c.get('license') as LicenseEvaluation | undefined) ?? {
      state: 'missing',
      payload: null,
      error: 'License middleware not initialized.',
    };
    const access = canAccessModule(evaluation, moduleId, c.req.method);
    if (!access.allowed) {
      return c.json(
        {
          success: false,
          error: access.errorCode,
          module: moduleId,
          message: access.message,
          upgradeUrl: evaluation.renewUrl || 'https://chth.app/dashboard',
          renewUrl: evaluation.renewUrl || 'https://chth.app/dashboard',
        },
        access.statusCode,
      );
    }
    if (access.readOnly) {
      c.header('X-CHTH-License-Status', 'expired-readonly');
    }
    await next();
  };
}

export function getLicense(c: Context<{ Variables: Partial<LicenseVariables> }>): LicenseEvaluation {
  return c.get('license') ?? { state: 'missing', payload: null };
}
