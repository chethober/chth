// Writes kit/preview/index.html and fa.html: every piece of the kit on one page, in English and in
// Persian (RTL, Solar Hijri), with the theme toggle. Open them in a browser to see a change before
// syncing it. `npm run kit:preview`. The folder is git-ignored.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './kit.mjs';
import * as ui from '../kit/src/ui.js';
import { themeToggleHtml, THEME_INIT_JS } from '../kit/src/shell.js';
import * as auth from '../kit/src/auth.js';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(HUB, 'kit/preview');

const T = {
  en: { title: 'CHTH kit', name: 'Cheth Ober', people: ['Cheth Ober', 'Sara Kim', 'Ali Rezaei', 'Maya Lopez', 'Ivan Petrov', 'Noor Hassan'], bio: 'Bio', email: 'Email', plan: 'Plan', notes: 'Shown on your profile.', bad: 'That address is missing an @.' },
  fa: { title: 'کیت CHTH', name: 'چث اوبر', people: ['علی رضایی', 'سارا کریمی', 'مریم احمدی', 'رضا محمدی', 'نیما حسینی', 'زهرا موسوی'], bio: 'درباره', email: 'ایمیل', plan: 'طرح', notes: 'در نمایه نمایش داده می‌شود.', bad: 'این نشانی @ ندارد.' },
};

export function previewHtml(locale) {
  const t = T[locale];
  const dir = locale === 'fa' ? 'rtl' : 'ltr';
  const css = readFileSync(join(HUB, 'kit/dist/brand.css'), 'utf8');
  const js = readFileSync(join(HUB, 'kit/src/shell-runtime.js'), 'utf8') + '\n' + readFileSync(join(HUB, 'kit/src/ui-runtime.js'), 'utf8');
  const section = (title, body) => `<section><h2>${title}</h2><div class="demo">${body}</div></section>`;
  const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const body = [
    section('Buttons', [
      ui.buttonHtml({ label: 'Save', variant: 'primary', icon }),
      ui.buttonHtml({ label: 'Cancel' }),
      ui.buttonHtml({ label: 'Ghost', variant: 'ghost' }),
      ui.buttonHtml({ label: 'Delete', variant: 'danger' }),
      ui.buttonHtml({ label: 'Saving', variant: 'primary', loading: true }),
      ui.buttonHtml({ label: 'Add', variant: 'secondary', icon, iconOnly: true, attrs: { 'data-chth-tip': 'Add a workout' } }),
      ui.buttonHtml({ label: 'Small', size: 'sm' }), ui.buttonHtml({ label: 'Large', size: 'lg', variant: 'primary' }),
    ].join('')),
    section('Fields', `<div class="grid">${[
      ui.fieldHtml(locale, { label: t.email, name: 'email', type: 'email', required: true, value: 'cheth.example.com', error: t.bad, id: 'email' }),
      ui.fieldHtml(locale, { label: t.plan, name: 'plan', options: [{ value: 'free', label: 'Free' }, { value: 'pro', label: 'Pro' }], value: 'pro', id: 'plan' }),
      ui.fieldHtml(locale, { label: t.bio, name: 'bio', type: 'textarea', maxLength: 140, hint: t.notes, value: 'DevOps, Linux and coffee.', rows: 3, id: 'bio' }),
    ].join('')}</div>`),
    section('Segmented control and switch', ui.segmentedHtml({ name: 'range', label: 'Range', options: [{ value: 'w', label: 'Week' }, { value: 'm', label: 'Month' }, { value: 'y', label: 'Year' }], value: 'm' })
      + `<div style="width:300px">${ui.switchHtml({ label: 'Rest timer', hint: 'Starts after each set', name: 'timer', checked: true })}${ui.switchHtml({ label: 'Sounds', name: 'sounds' })}</div>`),
    section('Stepper', ui.stepperHtml(locale, { value: 8, min: 1, max: 30, label: 'Reps', unit: locale === 'fa' ? 'تکرار' : 'reps' }) + ui.stepperHtml(locale, { value: 20, step: 2.5, min: 0, label: 'Weight', unit: 'kg' })),
    section('Rating', ui.ratingHtml(locale, { value: 4.5, count: 128 }) + ui.ratingHtml(locale, { name: 'stars', value: 3, label: 'Your rating', size: 'lg' })),
    section('Badges and chips', [ui.badgeHtml({ label: 'Live', tone: 'success', dot: true }), ui.badgeHtml({ label: 'Low stock', tone: 'warning' }), ui.badgeHtml({ label: 'PR', tone: 'accent', solid: true }), ui.badgeHtml({ label: '3', tone: 'danger', solid: true }), ui.badgeHtml({ label: 'Beta', tone: 'info' }), ui.badgeHtml({ label: 'Draft' })].join('')
      + `<div class="row" id="chips">${[ui.chipHtml(locale, { label: 'Vegan', name: 'diet', selected: true, count: 12 }), ui.chipHtml(locale, { label: 'Gluten-free', name: 'diet', count: 4 }), ui.chipHtml(locale, { label: 'TypeScript', removable: true }), ui.chipHtml(locale, { label: 'Hono', removable: true })].join('')}</div>`),
    section('Avatars', [ui.avatarHtml({ name: t.people[0], size: 'lg', status: 'online' }), ui.avatarHtml({ name: t.people[1], src: 'https://broken.invalid/x.png', status: 'away' }), ui.avatarHtml({ name: t.people[2], size: 'sm' }), ui.avatarGroupHtml(locale, { people: t.people.map((name) => ({ name })), max: 4, label: 'On shift' })].join('')),
    section('Tabs', ui.tabsHtml({ id: 'tabs', label: 'Stats', tabs: [{ id: 'w', label: 'Workouts', count: 12, panel: '<p>12 workouts this month.</p>' }, { id: 'p', label: 'Personal records', panel: '<p>3 new PRs.</p>' }, { id: 'b', label: 'Body', panel: '<p>Weight and measurements.</p>' }] })),
    section('Dialog, popover, copy and share', ui.buttonHtml({ label: 'Open dialog', variant: 'primary', attrs: { 'data-chth-open': 'dlg' } })
      + ui.dialogHtml(locale, { id: 'dlg', title: 'Delete this workout?', description: 'It goes from your history and your stats.', sheet: true, body: '<p>You can’t undo this.</p>', actions: ui.buttonHtml({ label: 'Cancel', attrs: { 'data-chth-close': 'cancel' } }) + ui.buttonHtml({ label: 'Delete', variant: 'danger', type: 'submit', value: 'delete' }) })
      + ui.popoverHtml({ id: 'pop', trigger: 'More', content: '<ul class="chth-menu"><li><button type="button">Rename</button></li><li><button type="button">Duplicate</button></li><li><button type="button">Archive</button></li></ul>' })
      + ui.copyButtonHtml(locale, { text: 'https://chth.wtf' }) + ui.shareButtonHtml(locale, { url: 'https://chth.space/programs', ref: 'preview', title: 'CHTH Gym' })),
    section('Date picker', ui.datePickerHtml(locale, { name: 'day', value: '2026-11-11', min: '2026-01-01', time: { name: 'at', value: '18:30' } }) + ui.datePickerHtml(locale, { name: 'empty' })),
    section('Upload area', `<div style="width:100%">${ui.dropzoneHtml(locale, { name: 'files', accept: 'image/*', multiple: true, maxFiles: 3, maxSize: 5 * 1024 * 1024 })}</div>`),
    section('Onboarding checklist', `<div style="width:360px">${ui.checklistHtml(locale, { id: 'start', title: 'Get started', dismissible: false, steps: [{ id: 'a', label: 'Create your account', done: true }, { id: 'b', label: 'Log your first workout', href: '#', hint: 'Takes a minute' }, { id: 'c', label: 'Set a weekly goal', href: '#' }] })}</div>`),
    section('Empty state, skeleton, ring', `<div style="width:260px">${ui.emptyStateHtml({ icon: '🏋️', title: 'No workouts yet', text: 'Log one and it shows up here.', action: { label: 'Start', href: '#' }, compact: true })}</div><div style="width:200px">${ui.skeletonHtml(locale, { lines: 3 })}</div>${ui.ringHtml(locale, { value: 3, max: 7, label: '3/7' })}`),
    section('CHTH ID sign-in', (() => {
      const caller = { host: 'rose.example.com', org: 'Rose Café', kind: 'cafe', verified: true, product: 'cafe' };
      const col = (html) => `<div class="chth-auth__col" style="width:340px">${html}</div>`;
      return col(auth.loginCardHtml(locale, { caller, scopes: ['profile', 'email'], hrefs: { guest: '#' } }))
        + col(auth.loginCardHtml(locale, { state: 'approve', caller, approve: { code: 'A7K', deepLink: '#', expiresIn: 150 } }))
        + col(auth.notifyOptInCardHtml(locale, { linked: true, handle: '@aria', org: 'Rose Café', rows: auth.notifyRows('cafe', locale, 'Rose Café'), preview: { text: 'Rose Café: your order is ready for pickup.' } }))
        + col(auth.cafeReceiptTelegramCardHtml(locale, { deepLink: '#', signInHref: '#' }));
    })()),
  ].join('');
  return `<!doctype html><html lang="${locale}" dir="${dir}" data-chth-product="gym"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${t.title}</title>
<script>${THEME_INIT_JS}</script><style>${css}
body{margin:0;padding:24px 16px 80px;font-family:var(--chth-font-sans);background:var(--chth-ink);color:var(--chth-paper)}
:root[data-theme=light] body{background:var(--chth-paper);color:var(--chth-ink)}
main{max-width:860px;margin:0 auto} h1{font-family:var(--chth-font-display);display:flex;align-items:center;justify-content:space-between}
section{border-top:1px solid var(--chth-line);padding:20px 0} section>h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;opacity:.6;margin:0 0 14px}
.demo,.row{display:flex;flex-wrap:wrap;gap:12px;align-items:center}.row{width:100%}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;width:100%}</style></head>
<body><main><h1>${t.title}${themeToggleHtml(locale)}</h1>${body}</main><script>${js}</script></body></html>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'index.html'), previewHtml('en'));
  writeFileSync(join(OUT, 'fa.html'), previewHtml('fa'));
  console.log(`Wrote ${join('kit/preview', 'index.html')} and fa.html`);
}
