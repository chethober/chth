/** Public-menu filter helpers: dietary, allergens, and food/drink by category icon. */

export const DEFAULT_TAGLINE = 'Find your usual. Find a new usual.';

/** Café-written about line, or the shared default when unset. */
export function resolveTagline(tagline?: string | null): string {
  const text = typeof tagline === 'string' ? tagline.trim() : '';
  return text || DEFAULT_TAGLINE;
}

export type MenuCourse = 'food' | 'drink';

/** Bakery and brunch icons are food; tea, coffee and cold drinks are drinks. */
export function courseFromCategoryIcon(icon?: string | null): MenuCourse {
  return icon === 'Cake' || icon === 'Utensils' ? 'food' : 'drink';
}

export type PublicMenuFilterInput = {
  dietaryLabels?: string | null;
  allergens?: string | null;
  isInStock?: boolean;
  name?: string | null;
  description?: string | null;
  badge?: string | null;
  categoryIcon?: string | null;
};

export type PublicMenuFilters = {
  dietary?: string;
  allergen?: string;
  course?: '' | MenuCourse;
  onlyInStock?: boolean;
  query?: string;
};

/** Whether one menu item matches the public filter bar. */
export function matchesPublicMenuFilters(item: PublicMenuFilterInput, filters: PublicMenuFilters): boolean {
  const dietary = filters.dietary?.trim().toLowerCase() || '';
  const allergen = filters.allergen?.trim().toLowerCase() || '';
  const course = filters.course || '';
  const query = filters.query?.trim().toLocaleLowerCase() || '';

  if (dietary) {
    const labels = item.dietaryLabels?.split(',').map(label => label.trim().toLowerCase()) || [];
    if (!labels.includes(dietary)) return false;
  }
  if (allergen) {
    if (!item.allergens || item.allergens.toLowerCase() === 'unknown') return false;
    if (item.allergens.split(',').some(label => label.trim().toLowerCase() === allergen)) return false;
  }
  if (filters.onlyInStock && !item.isInStock) return false;
  if (course && courseFromCategoryIcon(item.categoryIcon) !== course) return false;
  if (query && ![item.name, item.description, item.badge].some(value => value?.toLocaleLowerCase().includes(query))) return false;
  return true;
}
