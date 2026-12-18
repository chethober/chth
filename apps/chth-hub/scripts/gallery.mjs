// Dev-only state matrix. Writes gallery/index.html for the Playwright visual test.
// `pnpm --filter chth-hub run kit:gallery`.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ui from '@chth/ui/ui';
import * as auth from '@chth/ui/auth';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..');
const UI_SRC = fileURLToPath(new URL('./', import.meta.resolve('@chth/ui')));
const OUT = join(HUB, 'gallery');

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
  const dir = join(UI_SRC, 'styles/fonts');
  return css.replace(/url\("(?:\.\.\/dist\/)?fonts\/([^"]+)"\)/g, (_, file) => {
    const body = readFileSync(join(dir, file));
    return `url("data:font/woff2;base64,${body.toString('base64')}")`;
  });
}

function galleryCss() {
  const styles = join(UI_SRC, 'styles');
  const tokens = readFileSync(join(styles, 'tokens.css'), 'utf8');
  const fonts = embedFonts(readFileSync(join(styles, 'fonts.css'), 'utf8'));
  const components = readFileSync(join(styles, 'components.css'), 'utf8');
  return `${tokens}\n${fonts}\n${components}`;
}

export function galleryHtml() {
  const css = galleryCss();
  const js = readFileSync(join(UI_SRC, 'kit/ui-runtime.js'), 'utf8');
  const sections = ['en', 'fa'].flatMap((locale) => ['dark', 'light'].map((theme) => block(locale, theme))).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CHTH kit gallery</title><style>${css}
  body{margin:0;background:#111;color:#eee;font-family:var(--chth-font-sans)}
  section{padding:16px;display:grid;gap:12px;max-width:420px}
  section[data-theme="dark"]{background:var(--chth-ink);color:var(--chth-paper)}
  section[data-theme="light"]{background:var(--chth-paper);color:var(--chth-ink)}
  </style></head><body>${sections}<script>${js}</script></body></html>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'index.html'), galleryHtml());
  console.log('Wrote gallery/index.html (dev only)');
}
