import type { BusinessVertical, ModuleId, ModuleMetadata, PlanTier } from '@chth/types';

export interface VerticalPreset {
  id: BusinessVertical;
  name: string;
  tagline: string;
  defaultModules: ModuleId[];
  recommendedTier: PlanTier;
}

export const MODULE_CATALOG: ModuleMetadata[] = [
  {
    id: 'cafe',
    name: 'Café & KDS',
    description: 'QR table menu, dining tables, station kitchen display tickets, and scheduled pickup slots.',
    monthlyPriceCents: 0,
    recommendedFor: ['cafe'],
  },
  {
    id: 'gym',
    name: 'Gym & Fitness Coaching',
    description: 'Exercise library (CDN GIFs), training programs, member assignments, PR & volume logs, check-ins.',
    monthlyPriceCents: 0,
    recommendedFor: ['gym'],
  },
  {
    id: 'book',
    name: 'Book & Events',
    description: 'Staff weekly schedules, conflict-free 1:1 slot booking, deposits, and group event seats.',
    monthlyPriceCents: 0,
    recommendedFor: ['salon', 'clinic', 'gym'],
  },
  {
    id: 'store',
    name: 'Store & Shipping',
    description: 'Multi-gateway checkout, shipping zones, carrier tracking, and fulfillment workflows.',
    monthlyPriceCents: 0,
    recommendedFor: ['retail', 'cafe', 'gym'],
  },
];

export const VERTICAL_PRESETS: VerticalPreset[] = [
  {
    id: 'cafe',
    name: 'Café & Restaurant',
    tagline: 'QR table menu, kitchen display tickets, Core BOM inventory & CRM loyalty.',
    defaultModules: ['cafe'],
    recommendedTier: 'free',
  },
  {
    id: 'gym',
    name: 'Gym & Fitness Studio',
    tagline: 'Workout programs, coach scheduling, member check-ins, and supplement storefront.',
    defaultModules: ['gym', 'book', 'store'],
    recommendedTier: 'free',
  },
  {
    id: 'salon',
    name: 'Salon, Spa & Wellness',
    tagline: 'Staff time-slot booking, deposit collection, retail care products & commissions.',
    defaultModules: ['book', 'store'],
    recommendedTier: 'free',
  },
  {
    id: 'retail',
    name: 'Retail & E-Commerce',
    tagline: 'Online storefront, shipping zones, Core SKU stock, POS & customer wallets.',
    defaultModules: ['store'],
    recommendedTier: 'free',
  },
  {
    id: 'clinic',
    name: 'Clinic & Practice',
    tagline: 'Practitioner availability, appointment buffers, deposits & CRM history.',
    defaultModules: ['book'],
    recommendedTier: 'free',
  },
  {
    id: 'general',
    name: 'Custom Business OS',
    tagline: 'Core Engine (Catalog+Inventory, CRM+Loyalty, Accounting, HR) + pick any products.',
    defaultModules: ['cafe', 'gym', 'book', 'store'],
    recommendedTier: 'free',
  },
];

export function calculateMonthlyTotalCents(_modules: ModuleId[], _tier: PlanTier): number {
  return 0;
}
