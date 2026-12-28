export type WorkspaceSurface = 'public' | 'desk' | 'admin';

export interface TenantBindings {
  DB: D1Database;
  KV: KVNamespace;
  ASSETS: Fetcher;
  MEDIA_R2?: R2Bucket;
  CHTH_ID_ORIGIN?: string;
  CHTH_JWKS_URL?: string;
  AD_SERVE_URL?: string;
  TENANT_ID?: string;
  TENANT_OWNER_ID?: string;
  TENANT_VERTICAL?: string;
  TENANT_CITY?: string;
  TENANT_COUNTRY?: string;
  SETUP_TOKEN?: string;
  SESSION_SECRET?: string;
  ADMIN_PASSWORD?: string;
  DESK_PASSWORD?: string;
  GYM_CDN_BASE_URL?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  ZARINPAL_MERCHANT_ID?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_HOSTNAMES?: string;
  /** Comma-separated product ids set by the chth.app dashboard deployer. */
  ENABLED_MODULES?: string;
}

export interface TenantVariables {
  surface: WorkspaceSurface;
  authed: boolean;
  actorId?: string;
  chthUserId?: string;
  role?: 'owner' | 'admin' | 'manager' | 'staff' | 'customer';
  permissions?: string[];
  surfaces?: string[];
  surfaceAccess?: { daily: boolean; admin: boolean };
}

export type TenantEnv = {
  Bindings: TenantBindings;
  Variables: TenantVariables;
};
