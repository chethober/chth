// Dev-only state matrix. Writes kit/gallery/index.html and stops there.
// Not part of dist, not copied by `npm run sync`, not a route on any site.
// `npm run kit:gallery`. The folder is git-ignored.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './kit.mjs';
import * as ui from '../kit/src/ui.js';
import * as auth from '../kit/src/auth.js';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(HUB, 'kit/gallery');

function block(locale, theme) {
  const dir = locale === 'fa' || locale === 'ar' ? 'rtl' : 'ltr';
  const label = locale === 'fa' ? 'ذخیره' : 'Save';
  const body = [
    ui.buttonHtml(locale, { label, variant: 'solid', tone: 'accent' }),
    ui.buttonHtml(locale, { label: locale === 'fa' ? 'حذف' : 'Delete', variant: 'solid', tone: 'danger' }),
    ui.buttonHtml(locale, { label: locale === 'fa' ? 'خاموش' : 'Off', variant: 'primary', disabled: true }),
    ui.fieldHtml(locale, { label: locale === 'fa' ? 'ایمیل' : 'Email', name: 'e', id: `${locale}-${theme}-e`, value: 'a', required: true, error: locale === 'fa' ? 'لازم است' : 'Required' }),
    ui.dropzoneHtml(locale, { name: 'f', accept: 'image/*', maxSize: 5 * 1024 * 1024 }),
    ui.avatarGroupHtml(locale, { people: (locale === 'fa' ? ['علی رضایی', 'سارا', 'مریم', 'رضا'] : ['Cheth Ober', 'Sara', 'Maya', 'Ivan']).map((name) => ({ name })), max: 3 }),
    ui.noticeHtml(locale, { tone: 'warning', title: locale === 'fa' ? 'توجه' : 'Heads up', text: locale === 'fa' ? 'یک مورد مانده.' : 'One thing left.' }),
    ui.timePickerHtml(locale, { name: 'at', value: '18:30' }),
    auth.loginCardHtml(locale, { caller: { host: 'rose.example.com', org: 'Rose', kind: 'cafe', product: 'cafe' }, termsHref: locale === 'fa' ? null : undefined, privacyHref: locale === 'fa' ? null : undefined }),
  ].join('');
  return `<section id="${locale}-${theme}" lang="${locale}" dir="${dir}" data-theme="${theme}">${body}</section>`;
}

/** Inline the woff2 files so a file:// gallery and CI load the same faces. */
function embedFonts(css) {
  const dir = join(HUB, 'kit/dist/fonts');
  return css.replace(/url\("(?:\.\.\/dist\/)?fonts\/([^"]+)"\)/g, (_, file) => {
    const body = readFileSync(join(dir, file));
    return `url("data:font/woff2;base64,${body.toString('base64')}")`;
  });
}

export function galleryHtml() {
  const css = embedFonts(readFileSync(join(HUB, 'kit/dist/brand.css'), 'utf8'));
  const js = readFileSync(join(HUB, 'kit/src/ui-runtime.js'), 'utf8');
  const sections = ['en', 'fa'].flatMap((locale) => ['dark', 'light'].map((theme) => block(locale, theme))).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CHTH kit gallery</title><style>${css}
  body{margin:0;background:#111;color:#eee;font-family:var(--chth-font-sans)}
  section{padding:16px;display:grid;gap:12px;max-width:420px}
  section[data-theme="dark"]{background:var(--chth-ink);color:var(--chth-paper)}
  section[data-theme="light"]{background:var(--chth-paper);color:var(--chth-ink)}
  </style></head><body>${sections}<script>${js}</script></body></html>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'index.html'), galleryHtml());
  console.log('Wrote kit/gallery/index.html (dev only, not synced)');
}
