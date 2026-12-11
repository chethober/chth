// Users without a real email (Telegram sign-in, guests) keep a placeholder in the NOT NULL,
// UNIQUE `email` column. It is never shown and never used to match anyone.

const PLACEHOLDER_DOMAINS = ['@chth.local', '@guest.local', '@local.app'];

export const placeholderEmail = (chthUserId: string) => `${chthUserId.toLowerCase()}@chth.local`;

export const isPlaceholderEmail = (email: string | null | undefined) =>
  !email || PLACEHOLDER_DOMAINS.some((domain) => email.toLowerCase().endsWith(domain));

/** The user as the browser sees it: no placeholder email. */
export function publicUser<T extends { email?: string | null; google_id?: string | null; chth_user_id?: string | null }>(user: T) {
  const { google_id: _g, chth_user_id: _c, ...rest } = user;
  return { ...rest, email: isPlaceholderEmail(user.email) ? '' : user.email };
}
