export const MODULE_IDS = [
  'cafe',
  'gym',
  'book',
  'store',
] as const;

export type ModuleId = (typeof MODULE_IDS)[number];

export type WorkspaceSurface = 'public' | 'daily' | 'admin';

export type TenantRole = 'owner' | 'admin' | 'manager' | 'staff' | 'customer';

export interface TenantUserAccess {
  chthUserId: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  role: TenantRole;
  surfaces: WorkspaceSurface[];
  permissions: string[];
  pinSet?: boolean;
  createdAt: string;
  lastSeenAt?: string;
}

export const VERTICAL_IDS = [
  'cafe',
  'gym',
  'salon',
  'retail',
  'clinic',
  'general',
] as const;

export type BusinessVertical = (typeof VERTICAL_IDS)[number];

export type PlanTier = 'free' | 'starter' | 'pro' | 'enterprise';

export type LicenseStatus = 'active' | 'grace' | 'expired' | 'revoked';

export interface LicenseJwtHeader {
  alg: 'EdDSA';
  typ: 'chth-license+jwt';
  kid: string;
}

export interface LicenseLimits {
  max_staff: number;
  max_locations: number;
}

export interface LicenseJwtPayload {
  iss: string;
  sub: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
  ver: number;
  tenant_id: string;
  cf_account_id: string;
  vertical: BusinessVertical;
  tier: PlanTier;
  modules: ModuleId[];
  grace_until?: number;
  limits: LicenseLimits;
}

export type LicenseEvaluationState =
  | 'active'
  | 'expired_readonly'
  | 'invalid'
  | 'missing';

export interface LicenseEvaluation {
  state: LicenseEvaluationState;
  payload: LicenseJwtPayload | null;
  error?: string;
  renewUrl?: string;
}

export interface ModuleMetadata {
  id: ModuleId;
  name: string;
  description: string;
  monthlyPriceCents: number;
  recommendedFor: BusinessVertical[];
}

export interface LicenseRecord {
  id: string;
  tenantId: string;
  ownerAccountId: string;
  planTier: PlanTier;
  modules: ModuleId[];
  maxStaff: number;
  maxLocations: number;
  status: LicenseStatus;
  jti: string;
  jwtVersion: number;
  issuedAt: number;
  expiresAt: number;
  graceUntil: number | null;
  paymentProvider: string | null;
  externalSubscriptionId: string | null;
  updatedAt: number;
}
