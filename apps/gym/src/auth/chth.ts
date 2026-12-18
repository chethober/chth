// ============================================================================
// CHTH ID (id.chth.wtf) sign-in: the gym is a first-party, confidential client. The browser goes
// to id.chth.wtf/authorize with a PKCE challenge, comes back to /api/auth/chth/callback with a
// one-time code, and this Worker redeems it with a request signed by SOURCE_SECRET_GYM.
// ============================================================================

import {
  CALLBACK_PATH,
  accountPrefs,
  authorizeUrl,
  exchangeFirstPartyCode,
  notifyAccount,
  pkcePair,
  randomToken,
  type IdAccount,
} from '@chth/ui/auth-protocol';
import { AUTH_ERROR_CODES, describeAuthError } from '@chth/ui/auth';
import type { Locale } from '@chth/ui/locales';
import type { Env } from '../types';

export const CLIENT_ID = 'gym';
export const LOGIN_COOKIE = 'chth_login';
const LOGIN_TTL_SECONDS = 600;

export type ChthAccount = IdAccount;

const GYM_ID_ORIGIN = 'https://id.chth.wtf';
const idOrigin = (env: Env) => (env.ID_ORIGIN || GYM_ID_ORIGIN).replace(/\/$/, '');

/** Signed calls to CHTH ID go through the service binding when there is one, else over HTTPS. */
function idCall(env: Env) {
  const binding = env.ID && typeof env.ID.fetch === 'function' ? env.ID : undefined;
  return {
    idOrigin: idOrigin(env),
    source: 'gym',
    secret: env.SOURCE_SECRET_GYM ?? '',
    ...(binding ? { fetch: (input: RequestInfo | URL, init?: RequestInit) => binding.fetch(input as any, init as any) } : {}),
  };
}

export const idConfigured = (env: Env) => !!env.SOURCE_SECRET_GYM;

export const callbackUrl = (requestUrl: string) => new URL(CALLBACK_PATH, requestUrl).toString();

/** The authorize URL, and the cookie that ties the sign-in to this browser. */
export async function startLogin(env: Env, requestUrl: string, opts: { locale: Locale; forceLogin?: boolean }) {
  const { verifier, challenge } = await pkcePair();
  const state = randomToken(24);
  const url = new URL(authorizeUrl({
    idOrigin: idOrigin(env),
    clientId: CLIENT_ID,
    redirectUri: callbackUrl(requestUrl),
    state,
    codeChallenge: challenge,
    scope: ['profile', 'email'],
    locale: opts.locale,
  }));
  if (opts.forceLogin) url.searchParams.set('prompt', 'login');
  const secure = new URL(requestUrl).protocol === 'https:' ? '; Secure' : '';
  const cookie = `${LOGIN_COOKIE}=${state}.${verifier}; Path=${CALLBACK_PATH}; HttpOnly; SameSite=Lax; Max-Age=${LOGIN_TTL_SECONDS}${secure}`;
  return { url: url.toString(), cookie };
}

export const clearLoginCookie = (requestUrl: string) =>
  `${LOGIN_COOKIE}=; Path=${CALLBACK_PATH}; HttpOnly; SameSite=Lax; Max-Age=0${new URL(requestUrl).protocol === 'https:' ? '; Secure' : ''}`;

/** The verifier of a sign-in this browser started, when `state` is the one it started. */
export function verifierFor(cookieHeader: string | undefined | null, state: string | undefined | null): string | null {
  const m = new RegExp(`(?:^|;\\s*)${LOGIN_COOKIE}=([^;]+)`).exec(cookieHeader ?? '');
  if (!m || !state) return null;
  const [saved, verifier] = m[1].split('.');
  return saved && verifier && saved === state ? verifier : null;
}

/** Redeems the authorization code. Throws when CHTH ID refuses it. */
export async function redeemCode(env: Env, code: string, verifier: string, requestUrl: string): Promise<ChthAccount> {
  const account = await exchangeFirstPartyCode({
    ...idCall(env),
    clientId: CLIENT_ID,
    code,
    codeVerifier: verifier,
    redirectUri: callbackUrl(requestUrl),
  });
  if (!account?.account_id || typeof account.account_id !== 'string') throw new Error('chth-id returned no account');
  return account as ChthAccount;
}

/** A message for a sign-in problem, in the visitor's language, from the kit's error list. */
export function authErrorText(locale: Locale, code: string | null | undefined): string {
  return describeAuthError(locale, code && (AUTH_ERROR_CODES as readonly string[]).includes(code) ? code : 'oauth_failed');
}

/** Reads or sets the workout-reminder switch kept at CHTH ID. `enabled` omitted reads it. */
export async function gymReminderSwitch(env: Env, accountId: string, enabled?: boolean): Promise<{ telegramLinked: boolean; enabled: boolean }> {
  const res = await accountPrefs({
    ...idCall(env),
    accountId,
    ...(enabled === undefined ? {} : { prefs: { gym_reminders: enabled } }),
  });
  return { telegramLinked: !!res.telegram_linked, enabled: !!res.prefs?.gym_reminders };
}

/** Sends today's workout reminder through @chththcbot. Skipped by CHTH ID unless the person opted in. */
export function sendWorkoutReminder(env: Env, accountId: string, dedupeKey: string) {
  return notifyAccount({ ...idCall(env), accountId, template: 'gym.workout_reminder', dedupeKey, url: 'https://chth.space/' });
}
