// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.
export const ID_ORIGIN: 'https://id.chth.me';
export const CALLBACK_PATH: '/api/auth/chth/callback';
export const ID_TOKEN_TTL_SECONDS: 300;
export interface PublicJwk { kty: 'OKP'; crv: 'Ed25519'; x: string; kid: string }
export interface PrivateJwk extends PublicJwk { d: string }
export const CHTH_ID_PUBLIC_KEYS: readonly PublicJwk[];
export function b64urlEncode(bytes: ArrayBuffer | Uint8Array): string;
export function b64urlDecode(text: string): Uint8Array;
export function randomToken(bytes?: number): string;
export function pkcePair(): Promise<{ verifier: string; challenge: string }>;
export function pkceChallenge(verifier: string): Promise<string>;
export function authorizeUrl(p: { idOrigin?: string; clientId: string; redirectUri: string; state: string; codeChallenge: string; scope?: string[]; locale?: string; nonce?: string }): string;
type Fetcher = { fetch?: typeof fetch; idOrigin?: string };
export interface IdAccount {
  account_id: string; name: string; picture: string | null; email?: string; email_verified?: boolean; locale: string;
  providers: ('google' | 'telegram')[]; telegram: { linked: boolean; handle: string | null };
  plan: { tier: 'free' | 'pro'; active: boolean; expires_at: number | null; ver: number }; aliases: string[];
}
export function exchangeFirstPartyCode(o: Fetcher & { source: string; secret: string; clientId: string; code: string; codeVerifier: string; redirectUri: string }): Promise<IdAccount>;
export function exchangeCafeCode(o: Fetcher & { clientId: string; code: string; codeVerifier: string; redirectUri: string }): Promise<{ id_token: string; expires_in: number; optin_ticket: string }>;
export function signIdToken(privateJwk: PrivateJwk, claims: Record<string, unknown>): Promise<string>;
export function verifyIdToken(token: string, o: { keys?: readonly { x: string; kid?: string }[]; audience: string; issuer?: string; nonce?: string; now?: number; leewaySeconds?: number }): Promise<{ ok: true; claims: Record<string, any> } | { ok: false; error: string }>;
export function signLicenseToken(privateJwk: PrivateJwk, claims: Record<string, unknown>): Promise<string>;
export function verifyLicenseToken(token: string, o?: { keys?: readonly { x: string; kid?: string }[]; issuer?: string; now?: number; leewaySeconds?: number; ignoreExpiration?: boolean }): Promise<{ ok: true; claims: Record<string, any>; expired: boolean } | { ok: false; error: string }>;
export const NOTIFY_TEMPLATES: Readonly<Record<'shop.order_paid' | 'shop.order_status' | 'shop.seller_sale' | 'shop.payout_sent' | 'gym.workout_reminder', { product: string; scope: string; required: string[] }>>;
export const CAFE_NOTIFY_TEMPLATES: Readonly<Record<'cafe.order_status' | 'cafe.booking_status' | 'cafe.promotion', { scope: string; required: string[] }>>;
export const CAFE_ORDER_STATUSES: readonly string[];
export const CAFE_BOOKING_STATUSES: readonly string[];
export function notifyAccount(o: Fetcher & { source: string; secret: string; accountId: string; template: keyof typeof NOTIFY_TEMPLATES; data?: Record<string, string | number>; dedupeKey?: string; url?: string }): Promise<{ ok: boolean; queued?: boolean; skipped?: string }>;
export function accountPrefs(o: Fetcher & { source: string; secret: string; accountId: string; prefs?: Record<string, boolean> }): Promise<{ ok: boolean; telegram_linked: boolean; prefs: Record<string, boolean> }>;
export function cafeOptin(o: Fetcher & { ticket: string; origin: string; prefs: { allow_transactional?: boolean; allow_promos?: boolean } }): Promise<{ status: 'ok'; notify_token: string } | { status: 'needs_telegram'; deep_link: string; poll_url: string }>;
export function cafeOrderLink(o: Fetcher & { orderId: string; origin: string; orderNumber?: string; trackingUrl?: string; cafeName?: string }): Promise<{ deep_link: string; token: string }>;
export function cafeNotify(o: Fetcher & { token: string; template: keyof typeof CAFE_NOTIFY_TEMPLATES; data?: Record<string, string> }): Promise<{ ok: boolean; queued?: boolean; skipped?: string }>;
