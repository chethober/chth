import type { BusinessVertical, ModuleId, PlanTier } from './license.ts';

export type TenantStatus = 'provisioning' | 'live' | 'failed' | 'suspended';

export interface TenantRecord {
  id: string;
  ownerAccountId: string;
  cfConnectionId: string;
  cfAccountId: string;
  name: string;
  slug: string;
  vertical: BusinessVertical;
  city: string;
  country: string;
  scriptName: string;
  d1DatabaseId: string | null;
  kvNamespaceId: string | null;
  r2BucketName: string | null;
  r2Enabled: boolean;
  customDomain: string | null;
  url: string | null;
  deskUrl: string | null;
  adminUrl: string | null;
  deployedVersion: string | null;
  status: TenantStatus;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProvisionTenantInput {
  ownerAccountId: string;
  cfAccountId: string;
  name: string;
  slug?: string;
  vertical: BusinessVertical;
  city?: string;
  country?: string;
  modules: ModuleId[];
  planTier: PlanTier;
  customDomain?: string | null;
  demoData?: boolean;
}

export interface ProvisionTenantResult {
  tenantId: string;
  scriptName: string;
  d1DatabaseId: string;
  kvNamespaceId: string;
  r2BucketName: string | null;
  r2Enabled: boolean;
  r2Warning?: string;
  url: string;
  deskUrl: string;
  adminUrl: string;
  setupToken: string;
  deployedVersion: string;
  licenseJwt: string;
}

export interface ReleaseAssetEntry {
  hash: string;
  size: number;
  contentType: string;
}

export interface ReleaseManifest {
  name: string;
  version: string;
  commit: string;
  builtAt: string;
  mainModule: string;
  compatibilityDate: string;
  compatibilityFlags: string[];
  runWorkerFirst: boolean;
  crons: string[];
  demoSql: string;
  assets: Record<string, ReleaseAssetEntry>;
}

export interface ShortLinkRecord {
  code: string;
  ownerAccountId: string;
  tenantId: string | null;
  kind: 'redirect' | 'table_qr' | 'menu_qr' | 'booking_qr' | 'campaign';
  targetUrl: string;
  metadata: Record<string, string>;
  clicks: number;
  active: boolean;
  expiresAt: number | null;
  createdAt: number;
  updatedAt: number;
}
