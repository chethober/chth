// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.
import type { Locale, Text } from './locales.js';
export const AUTH_BOT_USERNAME: 'chththcbot';
export const AUTH_ID_ORIGIN: 'https://id.chth.wtf';
export function botLink(start?: string): string;
export const AUTH_STRINGS: Record<string, Text>;
export const AUTH_WORDS: Record<Locale, string[]>;
export const AUTH_ERRORS: Record<'access_denied' | 'bot_denied' | 'bot_expired' | 'rate_limited' | 'invalid_redirect' | 'oauth_failed', Text>;
export const AUTH_ERROR_CODES: readonly string[];
export function describeAuthError(locale: Locale, code: string): string;
export const GOOGLE_SVG: string;
export const TELEGRAM_SVG: string;
export const AUTH_PAGE_JS: string;
export interface AuthCaller { host: string; name?: string; org?: string; product?: string; kind?: 'direct' | 'first-party' | 'cafe'; verified?: boolean }
export interface AuthHrefs { guest?: string; other?: string; back?: string; return?: string; continue?: string; link?: string; signOut?: string; merge?: string; cancel?: string }
export interface LoginCardOptions {
  state?: 'signin' | 'approve' | 'returning' | 'link' | 'done' | 'account';
  caller?: AuthCaller; error?: string | null; webview?: boolean; scopes?: string[]; sharePhone?: boolean;
  action?: string; fields?: Record<string, string>; hrefs?: AuthHrefs;
  approve?: { code: string; deepLink: string; qrSvg?: string; expiresIn?: number; pollUrl?: string; expiredHref?: string };
  returning?: { name: string; handle?: string; via?: 'google' | 'telegram'; avatar?: string };
  link?: { google: boolean; telegram: boolean; mergeAvailable?: boolean };
  account?: { name: string; handle?: string; via?: 'google' | 'telegram'; avatar?: string };
}
export interface LoginCardModel {
  state: string; locale: Locale; caller: Required<AuthCaller>; title: string; sub: string; vars: Record<string, string>;
  error: { code: string; message: string; dismiss: string } | null; webview: boolean; action: string; fields: Record<string, string>; hrefs: AuthHrefs;
  cafe: boolean; verifiedLabel: string | null;
  share: { title: string; rows: string[]; phone: { name: 'share_phone'; label: string; hint: string; checked: boolean } | null } | null;
  guestLabel: string | null; providers: { google: string; telegram: string };
  hints: { bot: string; webview: string; copyLink: string };
  legal: { text: string; terms: string; privacy: string; termsHref: string; privacyHref: string; noNotify: string };
  approve: any; returning: any; account: any; link: any; doneCta: string; backLabel: string;
}
export function loginCardModel(locale: Locale, opts?: LoginCardOptions): LoginCardModel;
export function loginCardHtml(locale: Locale, opts?: LoginCardOptions): string;
export interface LoginPageOptions extends LoginCardOptions {
  cssHref?: string; flagBase?: string; shellJs?: string; scriptNonce?: string; langHref?: (code: Locale) => string;
  leadHref?: string; idOrigin?: string;
  redirect?: string; title?: string; fonts?: boolean;
}
export function loginPageHtml(locale: Locale, opts?: LoginPageOptions): string;
export const loginPageModel: typeof loginCardModel;
export function linkCardModel(locale: Locale, opts?: LoginCardOptions): LoginCardModel;
export function linkCardHtml(locale: Locale, opts?: LoginCardOptions): string;
export interface NotifyRow { name: string; label: string; hint?: string; checked?: boolean }
export function notifyRows(product: 'cafe' | 'shop_buyer' | 'shop_seller' | 'gym', locale: Locale, org?: string): NotifyRow[];
export interface NotifyOptInOptions {
  org?: string; caller?: AuthCaller; linked: boolean; handle?: string; rows: NotifyRow[];
  preview?: { text: string; viewLabel?: string; muteLabel?: string }; linkHref?: string; action?: string; fields?: Record<string, string>;
}
export function notifyOptInCardModel(locale: Locale, opts: NotifyOptInOptions): any;
export function notifyOptInCardHtml(locale: Locale, opts: NotifyOptInOptions): string;
export interface AccountMenuOptions { user?: { name: string; avatar?: string; handle?: string; pro?: boolean } | null; signInHref?: string; accountHref?: string; signOutAction?: string; id?: string; fields?: Record<string, string> }
export function accountMenuModel(locale: Locale, opts?: AccountMenuOptions): any;
export function accountMenuHtml(locale: Locale, opts?: AccountMenuOptions): string;
export function cafeReceiptTelegramCardModel(locale: Locale, opts: { deepLink: string; signInHref?: string; org?: string }): any;
export function cafeReceiptTelegramCardHtml(locale: Locale, opts: { deepLink: string; signInHref?: string; org?: string }): string;
