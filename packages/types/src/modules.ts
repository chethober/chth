export const MODULE_IDS = [
  'cafe',
  'gym',
  'service',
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

export interface ModuleMetadata {
  id: ModuleId;
  name: string;
  description: string;
  recommendedFor: BusinessVertical[];
}
