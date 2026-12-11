import type { BusinessVertical, ModuleId, ModuleMetadata } from '@chth/types';

export interface VerticalPreset {
  id: BusinessVertical;
  name: string;
  tagline: string;
  defaultModules: ModuleId[];
}

export const MODULE_CATALOG: ModuleMetadata[] = [
  {
    id: 'cafe',
    name: 'Café & KDS',
    description: 'QR table menu, dining tables, station kitchen display tickets, and scheduled pickup slots.',
    recommendedFor: ['cafe'],
  },
  {
    id: 'gym',
    name: 'Gym & Fitness Coaching',
    description: 'Exercise library (CDN GIFs), training programs, member assignments, PR & volume logs, check-ins.',
    recommendedFor: ['gym'],
  },
  {
    id: 'service',
    name: 'Book & Events',
    description: 'Staff weekly schedules, conflict-free 1:1 slot booking, deposits, and group event seats.',
    recommendedFor: ['salon', 'clinic', 'gym'],
  },
  {
    id: 'store',
    name: 'Store & Shipping',
    description: 'Multi-gateway checkout, shipping zones, carrier tracking, and fulfillment workflows.',
    recommendedFor: ['retail', 'cafe', 'gym'],
  },
];

export const VERTICAL_PRESETS: VerticalPreset[] = [
  {
    id: 'cafe',
    name: 'Café & Restaurant',
    tagline: 'QR table menu, kitchen display tickets, Core BOM inventory & CRM loyalty.',
    defaultModules: ['cafe'],
  },
  {
    id: 'gym',
    name: 'Gym & Fitness Studio',
    tagline: 'Workout programs, coach scheduling, member check-ins, and supplement storefront.',
    defaultModules: ['gym', 'service', 'store'],
  },
  {
    id: 'salon',
    name: 'Salon, Spa & Wellness',
    tagline: 'Staff time-slot booking, deposit collection, retail care products & commissions.',
    defaultModules: ['service', 'store'],
  },
  {
    id: 'retail',
    name: 'Retail & E-Commerce',
    tagline: 'Online storefront, shipping zones, Core SKU stock, POS & customer wallets.',
    defaultModules: ['store'],
  },
  {
    id: 'clinic',
    name: 'Clinic & Practice',
    tagline: 'Practitioner availability, appointment buffers, deposits & CRM history.',
    defaultModules: ['service'],
  },
  {
    id: 'general',
    name: 'Custom Business OS',
    tagline: 'Core Engine (Catalog+Inventory, CRM+Loyalty, Accounting, HR) + pick any products.',
    defaultModules: ['cafe', 'gym', 'service', 'store'],
  },
];
