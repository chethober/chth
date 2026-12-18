// @chth/ui source. Edit this file; it is the kit, not a generated snapshot.
// The flag beside each language in the switcher. The flags are real artwork, not drawn here:
// packages/ui/flags, from the flag-icons project (MIT, LICENSE-flag-icons). scripts/copy-shared-assets.mjs
// copies them into each app's public/chth-flags. Pages show them as lazy <img>s. Persian is the
// Lion and Sun flag (fa.png, the pre-1979 state flag).

/** Each language's flag file in kit/flags. */
export const FLAG_FILES = Object.freeze({ en: 'en.svg', fa: 'fa.png', ar: 'ar.svg', ru: 'ru.svg', es: 'es.svg' });

/** The languages that have a flag file in kit/flags. */
export const FLAG_CODES = Object.freeze(Object.keys(FLAG_FILES));

/** The flag file's URL under `base` (where the site serves kit/flags), or '' when there is none. */
export function flagSrc(code, base) {
  if (!base || !FLAG_FILES[code]) return '';
  return `${String(base).replace(/\/+$/, '')}/${FLAG_FILES[code]}`;
}
