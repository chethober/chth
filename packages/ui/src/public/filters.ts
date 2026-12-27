export type MenuCourse = 'food' | 'drink';

export type PublicFilterItem = {
  id: string;
  name?: string | null;
  description?: string | null;
  badge?: string | null;
  isInStock?: boolean;
  dietaryLabels?: string | null;
  allergens?: string | null;
  categoryIcon?: string | null;
  attributesJson?: string | null;
};

export type PublicMenuFilters = {
  dietary?: string;
  allergen?: string;
  course?: '' | MenuCourse;
  onlyInStock?: boolean;
  onlySaved?: boolean;
  savedIds?: readonly string[];
  query?: string;
};

export const DIETARY_FILTERS = ['vegan', 'vegetarian', 'gluten-free'] as const;
export const ALLERGEN_FILTERS = ['milk', 'nuts', 'gluten', 'egg', 'soy'] as const;

function splitTags(value?: string | null): string[] {
  return (value || '')
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

export function parseItemAttributes(attributesJson?: string | null): { dietaryLabels: string; allergens: string } {
  if (!attributesJson) return { dietaryLabels: '', allergens: '' };
  try {
    const raw = JSON.parse(attributesJson) as Record<string, unknown>;
    const dietary = raw.dietary_labels ?? raw.dietaryLabels ?? raw.dietary ?? '';
    const allergens = raw.allergens ?? raw.allergen ?? '';
    return {
      dietaryLabels: Array.isArray(dietary) ? dietary.join(', ') : String(dietary || ''),
      allergens: Array.isArray(allergens) ? allergens.join(', ') : String(allergens || ''),
    };
  } catch {
    return { dietaryLabels: '', allergens: '' };
  }
}

export function courseFromCategoryIcon(icon?: string | null): MenuCourse {
  return icon === 'Cake' || icon === 'Utensils' ? 'food' : 'drink';
}

export function itemFilterFields(item: PublicFilterItem): PublicFilterItem {
  const parsed = parseItemAttributes(item.attributesJson);
  return {
    ...item,
    dietaryLabels: item.dietaryLabels || parsed.dietaryLabels,
    allergens: item.allergens || parsed.allergens,
  };
}

export function matchesPublicMenuFilters(item: PublicFilterItem, filters: PublicMenuFilters): boolean {
  const fields = itemFilterFields(item);
  const dietary = filters.dietary?.trim().toLowerCase() || '';
  const allergen = filters.allergen?.trim().toLowerCase() || '';
  const course = filters.course || '';
  const query = filters.query?.trim().toLocaleLowerCase() || '';

  if (dietary) {
    const labels = splitTags(fields.dietaryLabels);
    if (!labels.includes(dietary)) return false;
  }
  if (allergen) {
    if (!fields.allergens || fields.allergens.toLowerCase() === 'unknown') return false;
    if (splitTags(fields.allergens).includes(allergen)) return false;
  }
  if (filters.onlyInStock && !fields.isInStock) return false;
  if (filters.onlySaved && !(filters.savedIds || []).includes(fields.id)) return false;
  if (course && courseFromCategoryIcon(fields.categoryIcon) !== course) return false;
  if (query && ![fields.name, fields.description, fields.badge].some((value) => value?.toLocaleLowerCase().includes(query))) {
    return false;
  }
  return true;
}

export function pickSpinWinner<T extends { id: string }>(items: readonly T[], previousId?: string | null, random = Math.random): T | null {
  if (!items.length) return null;
  const pool = previousId ? items.filter((item) => item.id !== previousId) : [...items];
  const source = pool.length ? pool : [...items];
  return source[Math.floor(random() * source.length)] ?? null;
}
