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
    id: 'cafe-menu',
    name: 'Digital Menu & KDS',
    description: 'QR table menu, dining tables, station kitchen display tickets, and scheduled pickup slots.',
    monthlyPriceCents: 900,
    recommendedFor: ['cafe'],
  },
  {
    id: 'gym',
    name: 'Gym & Fitness Coaching',
    description: 'Exercise library (CDN GIFs), training programs, member assignments, PR & volume logs, check-ins.',
    monthlyPriceCents: 1200,
    recommendedFor: ['gym'],
  },
  {
    id: 'booking',
    name: 'Appointments & Events',
    description: 'Staff weekly schedules, conflict-free 1:1 slot booking, deposits, and group event seats.',
    monthlyPriceCents: 900,
    recommendedFor: ['salon', 'clinic', 'gym'],
  },
  {
    id: 'storefront',
    name: 'E-Commerce Storefront',
    description: 'Multi-gateway checkout, shipping zones, carrier tracking, and fulfillment workflows.',
    monthlyPriceCents: 1200,
    recommendedFor: ['retail', 'cafe', 'gym'],
  },
  {
    id: 'inventory',
    name: 'Inventory & BOM Recipes',
    description: 'Raw ingredients, recipe & variant BOM deductions, waste tracking, suppliers, and POs.',
    monthlyPriceCents: 700,
    recommendedFor: ['cafe', 'retail', 'salon'],
  },
  {
    id: 'loyalty',
    name: 'Loyalty, Cashback & Wallet',
    description: 'Stamp cards, reward points, stored-value wallets, and automated order cashback.',
    monthlyPriceCents: 700,
    recommendedFor: ['cafe', 'gym', 'salon', 'retail'],
  },
];

export const VERTICAL_PRESETS: VerticalPreset[] = [
  {
    id: 'cafe',
    name: 'Café & Restaurant',
    tagline: 'QR table menu, kitchen display tickets, ingredient BOM & loyalty club.',
    defaultModules: ['cafe-menu', 'inventory', 'loyalty'],
    recommendedTier: 'starter',
  },
  {
    id: 'gym',
    name: 'Gym & Fitness Studio',
    tagline: 'Workout programs, coach scheduling, member check-ins, and supplement storefront.',
    defaultModules: ['gym', 'booking', 'loyalty'],
    recommendedTier: 'pro',
  },
  {
    id: 'salon',
    name: 'Salon, Spa & Wellness',
    tagline: 'Staff time-slot booking, deposit collection, retail care products & commissions.',
    defaultModules: ['booking', 'inventory', 'loyalty'],
    recommendedTier: 'starter',
  },
  {
    id: 'retail',
    name: 'Retail & E-Commerce',
    tagline: 'Online storefront, shipping zones, SKU stock, POS & customer wallets.',
    defaultModules: ['storefront', 'inventory', 'loyalty'],
    recommendedTier: 'pro',
  },
  {
    id: 'clinic',
    name: 'Clinic & Practice',
    tagline: 'Practitioner availability, appointment buffers, deposits & CRM history.',
    defaultModules: ['booking'],
    recommendedTier: 'starter',
  },
  {
    id: 'general',
    name: 'Custom Business OS',
    tagline: 'Start with Universal Catalog, Accounting Ledger & Payroll, and pick your own modules.',
    defaultModules: [],
    recommendedTier: 'free',
  },
];

export function calculateMonthlyTotalCents(modules: ModuleId[], tier: PlanTier): number {
  if (tier === 'free' && modules.length === 0) return 0;
  const moduleSum = modules.reduce(
    (sum, id) => sum + (MODULE_CATALOG.find((m) => m.id === id)?.monthlyPriceCents ?? 0),
    0,
  );
  const tierDiscount = tier === 'enterprise' ? 0.85 : tier === 'pro' ? 0.9 : 1;
  return Math.round(moduleSum * tierDiscount);
}
