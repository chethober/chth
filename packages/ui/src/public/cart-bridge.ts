/** Shared public-cart keys and a window event so the storefront badge stays in sync. */

export const PUBLIC_CART_EVENT = 'chth:public-cart';
export const HOME_CART_KEY = 'chth_home_cart_v1';
export const STORE_CART_KEY = 'chth_store_cart_v1';
export const CAFE_CART_KEY = 'chth_cafe_cart_v1';

export function notifyPublicCart(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(PUBLIC_CART_EVENT));
}

export function readStoredJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredJson(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore quota / private mode */ }
  notifyPublicCart();
}

export function cartQuantity(lines: unknown): number {
  if (!Array.isArray(lines)) return 0;
  return lines.reduce((sum, line) => sum + Number((line as { quantity?: number })?.quantity || 0), 0);
}

export function readPublicCartCounts(): { home: number; store: number; cafe: number; total: number } {
  const home = cartQuantity(readStoredJson(HOME_CART_KEY, []));
  const store = cartQuantity(readStoredJson(STORE_CART_KEY, []));
  const cafe = cartQuantity(readStoredJson(CAFE_CART_KEY, []));
  return { home, store, cafe, total: home + store + cafe };
}

export function subscribePublicCart(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener(PUBLIC_CART_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(PUBLIC_CART_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
