import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LOCALES, dirOf, pickLocale, localeFromCookie, translator, formatNumber } from '../kit/src/locales.js';
import { PRODUCTS, otherProducts, productLink } from '../kit/src/products.js';
import { footerHtml, footerModel, FOOTER_STRINGS } from '../kit/src/footer.js';
import { languageMenuHtml, languageMenuModel, LANGUAGE_STRINGS } from '../kit/src/language-menu.js';
import { FLAG_CODES, flagSrc } from '../kit/src/flags.js';
import { createReporter, signedHeaders, verifySigned, pseudonym, startSource, signCommand, verifyCommand, urlPath } from '../kit/src/hub.js';
import { SHELL_STRINGS, SUN_SVG, THEME_INIT_JS, themeToggleHtml, toast, currentTheme, navbarHtml, navbarModel, NAV_LEADS, parseAnnouncement, bannerHtml, bannerId, cookieNoticeHtml } from '../kit/src/shell.js';
import * as ui from '../kit/src/ui.js';
import { UI_STRINGS, emptyStateHtml, emptyStateModel, skeletonHtml, ringHtml, ringModel, ringStyle, stepperHtml, stepperModel, dropzoneHtml, dropzoneModel, formatBytes } from '../kit/src/ui.js';
import { build, sync, brandCss, tokensCss } from '../scripts/kit.mjs';
import { contrastFailures } from '../scripts/contrast.mjs';
import { rewrite, tokenTable, skipReason } from '../scripts/tokens.mjs';
import * as auth from '../kit/src/auth.js';
import * as proto from '../kit/src/auth-protocol.js';
import { SONAR_JS } from '../kit/src/sonar.js';

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`); };

await test('every product and shared string has all five languages', () => {
  const codes = LOCALES.map((l) => l.code);
  assert.deepEqual(codes, ['en', 'fa', 'ar', 'ru', 'es']);
  for (const p of PRODUCTS) for (const field of ['name', 'tagline']) for (const c of codes) assert.ok(p[field][c], `${p.id}.${field}.${c}`);
  for (const [key, entry] of Object.entries({ ...FOOTER_STRINGS, ...LANGUAGE_STRINGS, ...SHELL_STRINGS, ...UI_STRINGS })) for (const c of codes) assert.ok(entry[c], `${key}.${c}`);
  const tokens = JSON.parse(readFileSync(new URL('../kit/brand/tokens.json', import.meta.url)));
  for (const c of codes) assert.ok(tokens.tagline[c]);
});

await test('signing works without a URL global (Telegram Serverless has none) and agrees with URL', async () => {
  for (const u of ['https://hub.test/ingest', 'https://hub.test/a/b?x=1#y', 'https://hub.test', 'http://h:8787/internal/stats?d=1']) {
    assert.equal(urlPath(u), new URL(u).pathname);
  }
  const real = globalThis.URL;
  delete globalThis.URL;
  try {
    const h = await signedHeaders({ source: 's', secret: 'k'.repeat(32), url: 'https://hub.test/ingest', body: '{}' });
    assert.match(h['X-Chth-Signature'], /^[0-9a-f]{64}$/);
  } finally { globalThis.URL = real; }
});

await test('a command verifies once signed, and not when forged, tampered with or stale', async () => {
  const secret = 'b'.repeat(32);
  const now = 1_800_000_000_000;
  const text = await signCommand(secret, { id: 'c1', cmd: 'ban', args: { user: 5, note: 'سلام' }, now });
  assert.deepEqual(await verifyCommand(secret, text, now), { id: 'c1', cmd: 'ban', args: { user: 5, note: 'سلام' }, at: now / 1000 });
  assert.equal(await verifyCommand('x'.repeat(32), text, now), null);
  assert.equal(await verifyCommand(secret, text.replace('"user":5', '"user":6'), now), null);
  assert.equal(await verifyCommand(secret, text, now + 301_000), null);
  assert.equal(await verifyCommand(secret, text, now - 301_000), null);
  assert.equal(await verifyCommand('', text, now), null);
  assert.equal(await verifyCommand(secret, 'hello', now), null);
  // A well-formed message with the wrong signature.
  const json = text.split('\n')[1];
  assert.equal(await verifyCommand(secret, `chth1 ${'0'.repeat(64)}\n${json}`, now), null);
});

await test('locale picking, direction and translation fall back sensibly', () => {
  assert.equal(pickLocale([null, 'fa-IR,fa;q=0.9,en;q=0.8']), 'fa');
  assert.equal(pickLocale(['de-DE,de', 'es-MX']), 'es');
  assert.equal(pickLocale(['xx']), 'en');
  assert.equal(pickLocale([['ru-RU', 'en']]), 'ru');
  assert.equal(dirOf('ar'), 'rtl');
  assert.equal(dirOf('ru'), 'ltr');
  assert.equal(localeFromCookie('a=1; chth_lang=ar; b=2'), 'ar');
  assert.equal(localeFromCookie('chth_lang=zz'), null);
  const t = translator({ hi: { en: 'Hi {name}', fa: 'سلام {name}' } }, 'ru');
  assert.equal(t('hi', { name: 'A' }), 'Hi A');
  assert.equal(t('missing'), 'missing');
  assert.equal(formatNumber(1234, 'fa'), '۱٬۲۳۴');
});

await test('product links carry where the visitor came from', () => {
  const games = PRODUCTS.find((p) => p.id === 'chthgamesbot');
  const gym = PRODUCTS.find((p) => p.id === 'gym');
  assert.equal(productLink(games, 'gym'), 'https://t.me/chthgamesbot?start=src_gym');
  assert.equal(productLink(gym, 'chthapibot'), 'https://chth.space/?ref=chthapibot');
  assert.equal(productLink(gym), 'https://chth.space');
  assert.ok(!otherProducts('gym').some((p) => p.id === 'gym'));
  assert.equal(startSource('src_gym'), 'gym');
  assert.equal(startSource('abc123'), null);
});

await test('the footer points to chth.wtf with the CHTH mark and never lists bots or languages', () => {
  const m = footerModel('fa', 'shop');
  assert.equal(m.partOf, 'بخشی از CHTH');
  assert.equal(m.infoUrl, 'https://chth.wtf/?ref=shop');
  const html = footerHtml('en', 'gym');
  assert.match(html, /stroke="currentColor"/);
  assert.doesNotMatch(html, /t\.me|hreflang/);
});

await test('the language menu lists every language, marks the current one, and escapes', () => {
  assert.equal(languageMenuModel('fa').label, 'زبان');
  const html = languageMenuHtml('ar', { langHref: (c) => `/x?a=1&lang=${c}` });
  assert.match(html, /^<details class="chth-lang-menu">/);
  for (const code of ['en', 'fa', 'ar', 'ru', 'es']) assert.match(html, new RegExp(`hreflang="${code}"`));
  assert.match(html, /hreflang="ar" lang="ar" aria-current="true"/);
  assert.match(html, /a=1&amp;lang=ru/);
});

await test('the language menu shows the current code on the globe, and each language with its flag and code', () => {
  const m = languageMenuModel('fa', { flagBase: '/chth-flags/' });
  assert.equal(m.badge, 'FA');
  assert.equal(m.current.code, 'fa');
  assert.deepEqual(m.locales.map((l) => l.short), ['EN', 'FA', 'AR', 'RU', 'ES']);
  assert.equal(m.locales.find((l) => l.code === 'es').flagSrc, '/chth-flags/es.svg');
  assert.equal(languageMenuModel('fa').locales[0].flagSrc, '', 'no flagBase, no flags');
  assert.equal(flagSrc('xx', '/f'), '');
  // Every flag the kit lists is a real file in kit/flags, with its license beside it
  assert.deepEqual([...FLAG_CODES], ['en', 'fa', 'ar', 'ru', 'es']);
  assert.equal(m.locales.find((l) => l.code === 'fa').flagSrc, '/chth-flags/fa.png');
  for (const code of FLAG_CODES) {
    const file = readFileSync(new URL(`../kit/flags/${flagSrc(code, '.').slice(2)}`, import.meta.url));
    // The Persian flag is a PNG (the Lion and Sun), the rest flag-icons SVGs
    if (code === 'fa') assert.equal(file.subarray(1, 4).toString(), 'PNG');
    else assert.match(file.toString('utf8'), /^<svg/);
  }
  assert.match(readFileSync(new URL('../kit/flags/LICENSE-flag-icons', import.meta.url), 'utf8'), /MIT License/);

  const html = languageMenuHtml('fa', { flagBase: '/chth-flags' });
  assert.match(html, /<summary aria-label="زبان: فارسی"[^>]*>.*<span class="chth-lang-menu__badge" aria-hidden="true">FA<\/span><\/summary>/);
  assert.equal(html.match(/<img class="chth-flag" src="\/chth-flags\/[a-z]{2}\.(svg|png)" alt="" width="20" height="15" loading="lazy"/g).length, 5);
  assert.equal(html.match(/<path d="M20 6 9 17l-5-5"\/>/g).length, 1, 'only the current language is checked');
  assert.match(html, /aria-current="true"><span class="chth-lang-menu__check"><svg/);
  assert.match(html, /<span class="chth-lang-menu__name">English<\/span>/);
  assert.doesNotMatch(languageMenuHtml('fa'), /chth-flag/);
});

await test('signed requests verify once, and fail on tampering, skew or wrong secret', async () => {
  const url = 'https://hub.example/ingest';
  const body = JSON.stringify({ events: [{ type: 'start' }] });
  const headers = await signedHeaders({ source: 'chthgamesbot', secret: 's'.repeat(32), url, body });
  const secrets = { chthgamesbot: 's'.repeat(32) };
  const req = (b = body, h = headers) => new Request(url, { method: 'POST', headers: h, body: b });
  assert.equal((await verifySigned(req(), (s) => secrets[s])).source, 'chthgamesbot');
  assert.equal(await verifySigned(req(body.replace('start', 'tip')), (s) => secrets[s]), null);
  assert.equal(await verifySigned(req(), () => 'x'.repeat(32)), null);
  assert.equal(await verifySigned(req(), (s) => secrets[s], Date.now() + 10 * 60_000), null);
  const other = new Request('https://hub.example/other', { method: 'POST', headers, body });
  assert.equal(await verifySigned(other, (s) => secrets[s]), null, 'signature is bound to the path');
});

await test('the reporter pseudonymizes users and never throws', async () => {
  const calls = [];
  const r = createReporter({ url: 'https://hub.example/', source: 'gym', secret: 'k'.repeat(32), fetch: async (u, init) => { calls.push({ u, init }); return new Response('{}'); } });
  assert.equal(await r.track('signup', { plan: 'x' }, 12345), true);
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(calls[0].u, 'https://hub.example/ingest');
  assert.equal(sent.events[0].uid, await pseudonym('k'.repeat(32), 12345));
  assert.ok(!calls[0].init.body.includes('12345'));
  const broken = createReporter({ url: 'https://hub.example', source: 'gym', secret: 'k'.repeat(32), fetch: async () => { throw new Error('down'); } });
  const warn = console.warn; console.warn = () => {};
  assert.equal(await broken.track('signup'), false);
  console.warn = warn;
  assert.equal(await createReporter({ source: 'gym' }).track('signup'), false, 'unconfigured is a no-op');
});

await test('tokens v2 keep amber as the accent and every text pair at WCAG AA', () => {
  const tokens = JSON.parse(readFileSync(new URL('../kit/brand/tokens.json', import.meta.url)));
  const amber = tokens.primitive.palette.amber;
  assert.equal(tokens.version, 2);
  assert.equal(tokens.color.accent, amber['400'], 'brand accent is amber');
  assert.equal(tokens.color.onAccent, amber.ink);
  assert.equal(tokens.colorLight.accentText, amber['700'], 'light pages use the darker amber for text');
  assert.equal(tokens.color.accentV1, '#d4d4d8', 'the old neutral accent stays available');
  assert.equal(tokens.colorLight.accentV1, '#27272a');
  // The 4px grid is the primitive space scale; numbered pixel steps still resolve, including the deprecated 2px ones.
  for (const [step, value] of Object.entries(tokens.primitive.space)) {
    assert.equal(tokens.space[String(Number(step) * 4)], value, `space step ${step}`);
  }
  for (const [name, value] of Object.entries(tokens.primitive.radius)) assert.equal(tokens.radius[name], value);
  const css = tokensCss(tokens);
  assert.match(css, /--chth-accent: #f5b83d;/);
  assert.match(css, /--chth-accent-text: #f5b83d;/);
  assert.match(css, /--chth-accent-v1: #d4d4d8;/);
  assert.match(css, /--chth-type-md: 1rem;/);
  assert.match(css, /--chth-focus-width: 2px;/);
  assert.match(css, /--chth-danger-fill: #e11d48;/);
  const light = css.slice(css.indexOf(':root[data-theme="light"] {'));
  assert.match(light, /--chth-accent-text: #7a4e00;/);
  assert.match(light, /--chth-muted: #52525b;/);
  const bad = contrastFailures(tokens);
  assert.deepEqual(bad, [], bad.map((f) => `${f.theme} ${f.name} ${f.ratio.toFixed(2)}`).join('; '));
});

await test('brand.css exposes every token and product accent, for dark and light pages', () => {
  const tokens = JSON.parse(readFileSync(new URL('../kit/brand/tokens.json', import.meta.url)));
  const css = brandCss(tokens);
  assert.match(css, new RegExp(`--chth-accent: ${tokens.color.accent};`));
  assert.match(css, new RegExp(`--chth-cafe-accent: ${tokens.products.cafe.accent};`));
  // Light values apply when chosen, or from the system when nothing is chosen.
  const light = css.slice(css.indexOf(':root[data-theme="light"] {'));
  assert.match(light, new RegExp(`--chth-accent: ${tokens.colorLight.accent};`));
  assert.match(light, new RegExp(`--chth-shop-accent: ${tokens.products.shop.light.accent};`));
  assert.match(css, /@media \(prefers-color-scheme: light\) \{\n  :root:not\(\[data-theme\]\) \{/);
  assert.doesNotMatch(css, /--chth-cafe-light/);
  assert.match(css, /\[data-chth-product="gym"\]/);
  assert.match(css, /\.chth-footer \{/);
  const dist = build();
  assert.match(dist['brand.js'], /export const LOGO_SVG = "<svg/);
});

await test('sync vendors the kit into each repo and --check spots drift', () => {
  const root = mkdtempSync(join(tmpdir(), 'chth-sync-'));
  for (const d of ['chth.cafe/src', 'chth.gym/src', 'chth.shop/frontend', 'chth.shop/backend/src', 'bots/chthgamesbot/tgcloud/lib', 'bots/notabot', 'wtf']) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(join(root, 'bots/chthgamesbot/tgcloud/lib/tips.js'), '// old');
  const log = () => {};
  assert.equal(sync({ root, mono: root, log }), true);
  assert.ok(existsSync(join(root, 'chth.cafe/src/chth-kit/brand.css')));
  assert.ok(existsSync(join(root, 'chth.gym/src/chth-kit/footer.d.ts')));
  assert.ok(existsSync(join(root, 'chth.shop/backend/src/chth-kit/hub.mjs')));
  assert.ok(!existsSync(join(root, 'chth.shop/backend/src/chth-kit/brand.css')));
  assert.ok(existsSync(join(root, 'wtf/lib/chth-kit/brand.css')));
  assert.ok(!existsSync(join(root, 'wtf/lib/chth-kit/hub.js')));
  const tips = readFileSync(join(root, 'bots/chthgamesbot/tgcloud/lib/tips.js'), 'utf8');
  assert.match(tips, /More from CHTH/);
  assert.match(readFileSync(join(root, 'bots/chthgamesbot/hub_secrets.example.js'), 'utf8'), /HUB_SOURCE = 'chthgamesbot'/);
  assert.ok(existsSync(join(root, 'bots/chthgamesbot/tgcloud/lib/chth_products.js')));
  assert.ok(!existsSync(join(root, 'bots/notabot/tgcloud')));
  assert.equal(sync({ root, mono: root, check: true, log }), true);
  writeFileSync(join(root, 'chth.gym/src/chth-kit/products.js'), '// edited by hand');
  assert.equal(sync({ root, mono: root, check: true, log }), false);
});

await test('the shell loads on a server, and its browser scripts parse', () => {
  assert.equal(toast('hi'), null);
  assert.equal(toast.success('hi'), null);
  assert.equal(currentTheme(), 'dark');
  const files = build();
  assert.match(files['shell-script.js'], /export const SHELL_JS = "/);
  new Function(JSON.parse(files['shell-script.js'].match(/SHELL_JS = (".*");/)[1]));
  new Function(THEME_INIT_JS);
  // The sun's rays sit around it: every move in its path is absolute (no relative m/l starts).
  const sunPath = SUN_SVG.match(/<path d="([^"]+)"/)[1];
  assert.doesNotMatch(sunPath, /(^|[^0-9.])m/);
  assert.match(sunPath, /M4\.93 4\.93l1\.41 1\.41/);
  const btn = themeToggleHtml('fa', { className: 'x"y' });
  assert.match(btn, /data-chth-theme-toggle/);
  assert.match(btn, /aria-label="حالت تیره"/);
  assert.match(btn, /class="chth-theme x&quot;y"/);
});

await test('the navbar types each product\'s words, centres the mark and has language and theme on the left, profile on the right', () => {
  for (const [id, leads] of Object.entries(NAV_LEADS)) for (const l of LOCALES) assert.ok(leads[l.code]?.length >= 2, `${id}.${l.code}`);
  const m = navbarModel('fa', 'gym', { account: { href: '/api/auth/google' } });
  assert.deepEqual(m.words, NAV_LEADS.gym.fa);
  assert.equal(m.account.label, 'حساب');
  const html = navbarHtml('en', 'cafe', { home: '/', leadHref: '/#how', account: { href: '/signin' }, extra: '<a class="chth-nav__icon x">X</a>' });
  assert.match(html, /data-chth-type="\[&quot;CHTH Café&quot;/);
  assert.match(html, /<span class="chth-nav__type">CHTH Café<\/span>/);
  const start = html.slice(html.indexOf('chth-nav__start'), html.indexOf('chth-nav__logo'));
  const end = html.slice(html.indexOf('chth-nav__end'));
  assert.ok(start.indexOf('chth-lang-menu') < start.indexOf('data-chth-theme-toggle') && start.indexOf('data-chth-theme-toggle') < start.indexOf('chth-nav__lead'));
  assert.ok(end.indexOf('class="chth-nav__icon x"') < end.indexOf('href="/signin"'));
  assert.doesNotMatch(end, /chth-lang-menu|data-chth-theme-toggle/);
  const bare = navbarHtml('en', 'wtf', { account: null, language: false, overlay: true });
  assert.doesNotMatch(bare, /chth-lang-menu|aria-label="Account"/);
  assert.match(bare, /class="chth-nav chth-nav--overlay"/);
});

await test('the footer is a CHTH call with source, docs, API, privacy and terms links', () => {
  const shop = footerModel('en', 'shop');
  assert.deepEqual(shop.links.map((l) => l.id), ['source', 'docs', 'api', 'privacy', 'terms']);
  assert.equal(shop.links.find((l) => l.id === 'terms').href, 'https://chth.shop/terms');
  assert.equal(footerModel('en', 'gym').links.find((l) => l.id === 'privacy').href, 'https://chth.wtf/privacy/');
  assert.deepEqual(footerModel('en', 'gym').links.map((l) => l.id), ['source', 'docs', 'privacy', 'terms']);
  assert.deepEqual(footerModel('en', 'cafe', { legal: false }).links.map((l) => l.id), ['source', 'docs']);
  assert.deepEqual(footerModel('en', 'gym', { links: { docs: null } }).links.map((l) => l.id), ['source', 'privacy', 'terms']);
  const html = footerHtml('es', 'gym');
  assert.match(html, /href="https:\/\/chth\.wtf\/\?ref=gym">Descubre CHTH/);
  assert.match(html, /Código fuente/);
});

await test('banners are checked, escaped and closable until they change; the cookie notice is essential-only', () => {
  assert.deepEqual(parseAnnouncement({ text: '  ' }), { ok: true, announcement: null });
  assert.equal(parseAnnouncement({ text: 'x'.repeat(201) }).ok, false);
  assert.equal(parseAnnouncement({ text: 'Hi', url: 'http://a.b' }).ok, false);
  const a = parseAnnouncement({ text: '<b>Sale</b>', url: 'https://chth.shop' }).announcement;
  const html = bannerHtml(a, 'es');
  assert.match(html, /&lt;b&gt;Sale&lt;\/b&gt;/);
  assert.match(html, new RegExp(`data-chth-dismiss-id="${bannerId(a)}"`));
  assert.match(html, /aria-label="Cerrar"/);
  assert.notEqual(bannerId(a), bannerId({ ...a, text: 'Sale!' }));
  assert.equal(bannerHtml(null), '');
  const notice = cookieNoticeHtml('ru', { privacyHref: '/terms', version: '2' });
  assert.match(notice, /необходимые cookie/);
  assert.match(notice, /data-chth-dismiss="cookies" data-chth-dismiss-id="2"/);
  assert.match(notice, /href="\/terms"/);
});

await test('the scales become variables, and the components use them instead of raw values', () => {
  const tokens = JSON.parse(readFileSync(new URL('../kit/brand/tokens.json', import.meta.url)));
  const css = brandCss(tokens);
  assert.match(css, /--chth-space-16: 1rem;/);
  assert.match(css, /--chth-space-6: 0\.375rem;/);
  assert.match(css, /--chth-text-13: 0\.8125rem;/);
  assert.match(css, /--chth-radius-4: 4px;/);
  assert.match(css, /--chth-dur-250: 250ms;/);
  // Every step is on the 2px grid (text on 1px up to 18px) and named after its size.
  for (const [k, v] of Object.entries(tokens.space)) assert.equal(Number.parseFloat(v) * 16, Number(k), `space ${k}`);
  for (const [k, v] of Object.entries(tokens.text)) assert.equal(Number.parseFloat(v) * 16, Number(k), `text ${k}`);
  assert.match(css, /--chth-shadow-md: 0 8px/);
  assert.match(css, /--chth-ease-out: cubic-bezier\(0\.23, 1, 0\.32, 1\);/);
  assert.match(css, /--chth-dur-glass: 460ms;/);
  assert.match(css, new RegExp(`--chth-z-toast: ${tokens.z.toast};`));
  assert.match(css, /--chth-success-soft: color-mix/);
  // The soft accent is set again per product, or it would keep the brand accent there.
  assert.match(css, /\[data-chth-product="cafe"\] \{[^}]*--chth-product-accent-soft/);
  const components = readFileSync(new URL('../kit/brand/components.css', import.meta.url), 'utf8');
  assert.doesNotMatch(components, /cubic-bezier\(/, 'easing comes from --chth-ease-*');
  assert.doesNotMatch(components, /z-index: \d{2,}/, 'layers come from --chth-z-*');
  // The kit's own sizes are on the scale too: the codemod finds nothing left to swap.
  const left = rewrite(components, tokenTable(tokens), { apply: false }).counts;
  for (const [kind, c] of Object.entries(left)) assert.equal(c.swapped, 0, `${kind}: ${[...c.raw.keys()]}`);
  // tokens.css is brand.css without the components.
  assert.ok(css.startsWith(tokensCss(tokens)));
  assert.doesNotMatch(tokensCss(tokens), /\.chth-/);
  for (const v of components.matchAll(/var\((--chth-[a-z0-9-]+)/g)) {
    const name = v[1];
    if (/^--chth-(ring|toast-tone|glass|nav-|tabs-|tab-|seg-x|seg-w|avatar-hue|bottom-|banner-h|control-size)/.test(name)) continue;
    assert.match(css, new RegExp(`${name}:`), `${name} is defined`);
  }
});

await test('empty states escape their text and offer a link or a button', () => {
  const html = emptyStateHtml({ icon: '🏋️', title: 'No <workouts>', text: 'Log one & see it here', action: { label: 'Start', href: '/new?a=1&b=2' } });
  assert.match(html, /^<div class="chth-empty">/);
  assert.match(html, /No &lt;workouts&gt;/);
  assert.match(html, /Log one &amp; see it here/);
  assert.match(html, /<a class="chth-empty__action" href="\/new\?a=1&amp;b=2">Start<\/a>/);
  assert.match(emptyStateHtml({ title: 'x', action: { label: 'Go', id: 'go' } }), /<button type="button" class="chth-empty__action" id="go">Go<\/button>/);
  assert.doesNotMatch(emptyStateHtml({ title: 'x' }), /chth-empty__(icon|text|action)/);
  assert.equal(emptyStateModel({ title: 'x', compact: true, className: 'mt-4' }).className, 'chth-empty chth-empty--compact mt-4');
});

await test('skeletons announce loading once, in the page language, and stay within bounds', () => {
  const html = skeletonHtml('fa', { lines: 2 });
  assert.match(html, /role="status"><span class="chth-sr-only">در حال بارگذاری…<\/span>/);
  assert.equal(html.match(/class="chth-skeleton"/g).length, 2);
  assert.equal(skeletonHtml('en', { lines: 99 }).match(/class="chth-skeleton"/g).length, 12);
  assert.equal(skeletonHtml('en', { lines: 0 }).match(/class="chth-skeleton"/g).length, 1);
  assert.match(skeletonHtml('en', { shape: 'circle', width: '3rem', height: '3rem' }), /chth-skeleton--circle" style="width:3rem;height:3rem"/);
  assert.match(skeletonHtml('en', { shape: 'block', width: '"><x' }), /width:&quot;&gt;&lt;x/);
});

await test('progress rings clamp, describe themselves and turn green when full', () => {
  assert.equal(ringStyle(3, 7), '--chth-ring:0.429');
  assert.equal(ringStyle(9, 7), '--chth-ring:1');
  assert.equal(ringStyle(-1), '--chth-ring:0');
  assert.equal(ringStyle(1, 0), '--chth-ring:0');
  const html = ringHtml('es', { value: 3, max: 7, label: '3/7' });
  assert.match(html, /^<div class="chth-ring" style="--chth-ring:0\.429" role="progressbar" aria-valuemin="0" aria-valuemax="7" aria-valuenow="3" aria-label="Progreso">/);
  assert.match(html, /pathLength="100"/);
  assert.match(html, /<span class="chth-ring__label" aria-hidden="true">3\/7<\/span>/);
  assert.match(ringModel('en', { value: 7, max: 7 }).className, /chth-ring--done/);
  assert.doesNotMatch(ringModel('en', { value: 7, max: 7, done: false }).className, /done/);
  assert.equal(ringModel('en', { value: 0.5, size: 'lg', title: 'Week' }).className, 'chth-ring chth-ring--lg');
  assert.equal(ringModel('en', { value: 12, max: 10 }).value, 10);
});

await test('steppers are real number fields with labelled buttons that stop at the ends', () => {
  const html = stepperHtml('en', { value: 12, min: 1, max: 12, step: 1, name: 'reps', label: 'Reps', unit: 'reps' });
  assert.match(html, /^<div class="chth-stepper" data-chth-stepper>/);
  assert.match(html, /<input class="chth-stepper__input" type="number" inputmode="numeric" value="12" min="1" max="12" step="1" name="reps" aria-label="Reps">/);
  assert.match(html, /data-chth-step="-1" aria-label="Decrease Reps">/);
  assert.match(html, /data-chth-step="1" aria-label="Increase Reps" disabled>/, 'at max, + is off');
  assert.equal(stepperModel('en', { value: 2.5, step: 0.5 }).input.inputMode, 'decimal');
  assert.equal(stepperModel('fa', { label: 'وزن' }).decrease.label, 'کم کردن وزن');
  const empty = stepperModel('en', { min: 1 });
  assert.equal(empty.input.value, '');
  assert.equal(empty.decrease.disabled, false, 'an empty field can still be stepped');
  assert.match(stepperHtml('en', { unit: '<kg>', size: 'sm' }), /chth-stepper chth-stepper--sm[\s\S]*&lt;kg&gt;/);
});

await test('upload areas wrap a real file input and carry their limits and words to the script', () => {
  const html = dropzoneHtml('en', { name: 'photos', accept: 'image/png,.webp,image/*', multiple: true, maxFiles: 3, maxSize: 5 * 1024 * 1024 });
  assert.match(html, /^<div class="chth-drop" data-chth-drop data-chth-max-size="5242880" data-chth-max-files="3" data-chth-i18n="\{&quot;remove&quot;:/);
  assert.match(html, /<label class="chth-drop__zone"><input class="chth-drop__input" type="file" name="photos" accept="image\/png,.webp,image\/\*" multiple>/);
  assert.match(html, /Drop files here or <u>browse<\/u>/);
  assert.match(html, /PNG, WEBP, IMAGE · Up to 5 MB/);
  assert.match(html, /<p class="chth-drop__error" role="alert" hidden><\/p>/);
  const one = dropzoneModel('es', { accept: '.pdf' });
  assert.equal(one.maxFiles, 1, 'a single input takes one file');
  assert.deepEqual(one.title, { before: 'Suelta un archivo aquí o ', browse: 'elige uno', after: '' });
  assert.equal(dropzoneModel('en', { title: 'Add a photo', hint: '' }).title.browse, '', 'a title without {browse}');
  assert.equal(formatBytes(1536000), '1.5 MB');
  assert.equal(formatBytes(900), '900 B');
  assert.equal(formatBytes(5 * 1024 * 1024, 'fa'), '۵ MB');
});

await test('buttons: variants, links, icon-only names, and a loading button that cannot be pressed', () => {
  assert.equal(ui.buttonHtml({ label: 'Save <now>', variant: 'primary' }), '<button type="button" class="chth-btn chth-btn--primary chth-btn--md"><span class="chth-btn__label">Save &lt;now&gt;</span></button>');
  assert.match(ui.buttonHtml({ label: 'Docs', href: '/docs?a=1&b=2' }), /^<a class="chth-btn chth-btn--secondary chth-btn--md" href="\/docs\?a=1&amp;b=2">/);
  assert.match(ui.buttonHtml({ label: 'Add', icon: '<svg/>', iconOnly: true }), /aria-label="Add" title="Add"><span class="chth-btn__icon" aria-hidden="true"><svg\/><\/span><\/button>/);
  assert.match(ui.buttonHtml({ label: 'Go', loading: true, type: 'submit' }), /type="submit" class="[^"]*is-loading" aria-busy="true" disabled>/);
  assert.match(ui.buttonHtml({ label: 'Docs', href: '/x', disabled: true }), /^<button/, 'a disabled link is a disabled button');
});

await test('fields tie the label, hint, error and counter to the control', () => {
  const html = ui.fieldHtml('en', { label: 'Email', name: 'email', type: 'email', id: 'e', hint: 'We never share it', error: 'Missing @', required: true });
  assert.match(html, /<label class="chth-field__label" for="e">Email<\/label>/);
  assert.match(html, /<input class="chth-input" id="e" name="email" required aria-describedby="e-hint e-error" aria-invalid="true" type="email">/);
  assert.match(html, /<p class="chth-field__error" id="e-error">Missing @<\/p>/);
  assert.match(ui.fieldHtml('fa', { label: 'نام', name: 'n' }), /\(اختیاری\)/, 'optional, in the page language');
  const bio = ui.fieldHtml('en', { label: 'Bio', name: 'bio', type: 'textarea', maxLength: 140, value: 'hi' });
  assert.match(bio, /<textarea class="chth-textarea" id="chth-f-[a-z0-9]+" name="bio" rows="4" maxlength="140" data-chth-count>hi<\/textarea>/);
  assert.match(bio, /aria-hidden="true">2\/140<\/span>/);
  const sel = ui.fieldHtml('en', { label: 'Plan', name: 'plan', value: 'pro', options: [{ value: 'free', label: 'Free' }, { value: 'pro', label: 'Pro' }] });
  assert.match(sel, /<select class="chth-select"[^>]*><option value="free">Free<\/option><option value="pro" selected>Pro<\/option><\/select>/);
});

await test('segmented controls, switches and ratings are real form controls', () => {
  const seg = ui.segmentedHtml({ name: 'r', label: 'Range', options: [{ value: 'w', label: 'Week' }, { value: 'm', label: 'Month' }], value: 'm' });
  assert.match(seg, /role="radiogroup" aria-label="Range" data-chth-seg><span class="chth-seg__thumb" aria-hidden="true"><\/span>/);
  assert.match(seg, /value="w"><span>Week/);
  assert.match(seg, /value="m" checked>/);
  const sw = ui.switchHtml({ label: 'Sounds', name: 's', checked: true, hint: 'On every set' });
  assert.match(sw, /<input type="checkbox" role="switch" class="chth-switch__input" id="(chth-sw-[a-z0-9]+)" name="s" checked aria-describedby="\1-hint">/);
  const shown = ui.ratingHtml('en', { value: 4.5, count: 12 });
  assert.match(shown, /role="img" aria-label="4\.5 out of 5"/);
  assert.match(shown, /style="width:90%"/);
  const input = ui.ratingHtml('fa', { name: 'stars', value: 3 });
  assert.equal((input.match(/type="radio"/g) || []).length, 5);
  assert.match(input, /value="3" checked/);
  assert.ok(input.indexOf('value="5"') < input.indexOf('value="1"'), 'highest first, for the sibling rule');
  assert.match(input, /۳ ستاره/);
});

await test('copy and share buttons carry their text, a counted link and their words', () => {
  assert.equal(ui.withRef('https://chth.space/programs?x=1', 'tg'), 'https://chth.space/programs?x=1&ref=tg');
  assert.equal(ui.withRef('https://chth.space', undefined), 'https://chth.space');
  const share = ui.shareButtonHtml('es', { url: 'https://chth.cafe', ref: 'menu' });
  assert.match(share, /data-chth-share="https:\/\/chth\.cafe\/\?ref=menu"/);
  assert.match(share, /Compartir/);
  assert.match(ui.copyButtonHtml('en', { from: '#code' }), /data-chth-copy="" data-chth-copy-from="#code"/);
});

await test('dialogs are labelled, closable and become sheets; tooltips and popovers are attributes and the top layer', () => {
  const dlg = ui.dialogHtml('ru', { id: 'del', title: 'Удалить?', description: 'Навсегда', sheet: true, body: '<p>x</p>' });
  assert.match(dlg, /^<dialog id="del" class="chth-dialog chth-glass chth-dialog--md chth-dialog--sheet" data-chth-dialog aria-labelledby="del-title" aria-describedby="del-desc">/);
  assert.match(dlg, /<form method="dialog"/);
  assert.match(dlg, /value="cancel" class="chth-dialog__close" aria-label="Закрыть"/);
  assert.match(dlg, /data-chth-sheet-handle/);
  assert.equal(ui.opensDialog('del'), ' data-chth-open="del" aria-haspopup="dialog"');
  assert.equal(ui.tooltipAttr('Say "hi"'), ' data-chth-tip="Say &quot;hi&quot;"');
  const pop = ui.popoverHtml({ id: 'm', trigger: 'More', content: '<ul></ul>' });
  assert.match(pop, /popovertarget="m"/);
  assert.match(pop, /<div id="m" class="chth-popover chth-glass" popover data-chth-popover>/);
});

await test('badges, chips, avatars and tabs', () => {
  assert.equal(ui.badgeHtml({ label: 'Live', tone: 'success', dot: true }), '<span class="chth-badge chth-badge--success"><span class="chth-badge__dot" aria-hidden="true"></span>Live</span>');
  assert.match(ui.chipHtml('en', { label: 'Vegan', name: 'diet', selected: true }), /<label class="chth-chip"><input type="checkbox" class="chth-sr-only" name="diet" value="Vegan" checked>/);
  assert.match(ui.chipHtml('ar', { label: 'Go', removable: true }), /data-chth-chip="Go">[\s\S]*data-chth-chip-remove aria-label="إزالة Go"/);
  assert.equal(ui.initials('Cheth Ober'), 'CO');
  assert.equal(ui.initials('cher'), 'C');
  assert.equal(ui.initials(''), '?');
  assert.equal(ui.initials('علی رضایی'), 'ع‌ر');
  assert.equal(ui.nameHue('Cheth'), ui.nameHue('Cheth'));
  assert.match(ui.avatarHtml({ name: 'A B', src: 'x.png', status: 'online' }), /role="img" aria-label="A B"><span class="chth-avatar__initials" aria-hidden="true">AB<\/span><img class="chth-avatar__img" src="x.png"/);
  const group = ui.avatarGroupHtml('fa', { people: ['A', 'B', 'C', 'D', 'E', 'F'].map((name) => ({ name })), max: 4 });
  assert.equal((group.match(/aria-hidden="true">[A-F]</g) || []).length, 4);
  assert.match(group, />\+۲<\/span>/);
  const tabs = ui.tabsHtml({ id: 't', label: 'Stats', tabs: [{ id: 'a', label: 'A', panel: 'one' }, { id: 'b', label: 'B', panel: 'two' }], selected: 'b' });
  assert.match(tabs, /id="t-tab-a" aria-controls="t-panel-a" aria-selected="false" tabindex="-1"/);
  assert.match(tabs, /id="t-tab-b" aria-controls="t-panel-b" aria-selected="true" tabindex="0"/);
  assert.match(tabs, /id="t-panel-a" aria-labelledby="t-tab-a" tabindex="0" hidden>one/);
});

await test('the checklist counts its steps, hides until checked and comes back when the steps change', () => {
  const steps = [{ id: 'a', label: 'Sign up', done: true }, { id: 'b', label: 'Log a workout', href: '/new' }];
  const html = ui.checklistHtml('en', { id: 'start', title: 'Get started', steps });
  assert.match(html, /data-chth-dismiss="checklist-start" data-chth-dismiss-id="v-[a-z0-9]+" hidden/);
  assert.match(html, /1 of 2 done/);
  assert.match(html, /<a href="\/new">Log a workout<\/a>/);
  assert.match(html, /aria-valuenow="1"/);
  const v1 = ui.checklistModel('en', { id: 's', title: 't', steps }).version;
  const v2 = ui.checklistModel('en', { id: 's', title: 't', steps: [...steps, { id: 'c', label: 'More' }] }).version;
  assert.notEqual(v1, v2);
  assert.match(ui.checklistHtml('fa', { id: 'x', title: 't', dismissible: false, steps: steps.map((s) => ({ ...s, done: true })) }), /همه چیز آماده است/);
});

await test('the date picker keeps an ISO value and shows the page calendar', () => {
  assert.equal(ui.calendarFor('fa'), 'persian');
  assert.equal(ui.calendarFor('en'), 'gregory');
  assert.equal(ui.formatDate('2026-03-21', 'fa'), '۱ فروردین ۱۴۰۵');
  assert.equal(ui.formatDate('2026-11-11', 'en'), 'Nov 11, 2026');
  assert.equal(ui.formatDate('not a date', 'en'), '');
  const html = ui.datePickerHtml('fa', { name: 'day', value: '2026-11-11', min: '2026-01-01', time: { name: 'at', value: '18:30' } });
  assert.match(html, /data-chth-calendar="persian"/);
  assert.match(html, /<input type="date" class="chth-input chth-date__native" name="day" value="2026-11-11" min="2026-01-01"/);
  assert.match(html, /<span class="chth-date__text">۲۰ آبان ۱۴۰۵<\/span>/);
  assert.match(html, /<input type="time" class="chth-input chth-date__time" name="at" value="18:30"/);
  assert.match(ui.datePickerHtml('en', { name: 'd', value: '11/11/2026' }), /chth-date__button is-empty/, 'a non-ISO value is no value');
});

await test('both browser scripts are inlined and parse', () => {
  const files = build();
  const js = JSON.parse(files['shell-script.js'].match(/SHELL_JS = (".*");/)[1]);
  assert.match(js, /window\.chthShell/);
  assert.match(js, /window\.chthUi/);
  new Function(js);
});

await test('milestone toasts exist on the server side as no-ops, like the others', () => {
  assert.equal(toast.milestone('First workout', { detail: 'Day one done' }), null);
  const runtime = readFileSync(new URL('../kit/src/shell-runtime.js', import.meta.url), 'utf8');
  assert.match(runtime, /milestone: 1/);
  assert.match(runtime, /NOTIFICATIONS\[lang\(\)\]/);
});

await test('the token codemod swaps exact and near sizes, and leaves the rest alone', () => {
  const tokens = JSON.parse(readFileSync(new URL('../kit/brand/tokens.json', import.meta.url)));
  const t = tokenTable(tokens);
  const css = `.a { padding: 12px 0.375rem; margin: -8px auto 0; gap: 13px; font-size: 13px; font: italic 600 12.5px/1.4 serif;
  border-radius: 8px; border-top-left-radius: 3px; transition: opacity 160ms cubic-bezier(0.23, 1, 0.32, 1), transform .3s ease 50ms;
  width: 12px; padding: calc(8px + 2px); margin: 1px; animation: spin 40s linear infinite; transition-duration: 1ms; border-radius: 999px;
  padding-inline: var(--x, 8px); border-radius: 50%; gap: 52px; }`;
  const out = rewrite(css, t).text;
  assert.match(out, /padding: var\(--chth-space-12\) var\(--chth-space-6\);/);
  assert.match(out, /margin: calc\(-1 \* var\(--chth-space-8\)\) auto 0;/);
  assert.match(out, /gap: var\(--chth-space-12\);/, '13px: ties go to the smaller step');
  assert.match(out, /font-size: var\(--chth-text-13\);/);
  assert.match(out, /font: italic 600 var\(--chth-text-12\)\/1\.4 serif;/);
  assert.match(out, /border-radius: var\(--chth-radius-sm\);/, 'named corners first');
  assert.match(out, /border-top-left-radius: var\(--chth-radius-2\);/);
  assert.match(out, /transition: opacity var\(--chth-dur-150\) var\(--chth-ease-out\), transform var\(--chth-dur-300\) ease 50ms;/);
  for (const kept of ['width: 12px', 'calc(8px + 2px)', 'margin: 1px', 'spin 40s', 'transition-duration: 1ms', 'var(--x, 8px)', 'border-radius: 50%', 'gap: 52px']) assert.ok(out.includes(kept), kept);
  assert.match(out, /border-radius: var\(--chth-radius-full\);/);
  // Style objects in TSX, camelCase.
  assert.equal(rewrite("style={{ fontSize: '11px', paddingTop: '4px', gap: 8 }}", t).text, "style={{ fontSize: 'var(--chth-text-11)', paddingTop: 'var(--chth-space-4)', gap: 8 }}");
  // --exact moves no length: 13px stays, 12px is swapped; durations still snap.
  const exact = rewrite('.a { gap: 13px; padding: 12px; transition: x 160ms; }', tokenTable(tokens, { exact: true })).text;
  assert.equal(exact, '.a { gap: 13px; padding: var(--chth-space-12); transition: x var(--chth-dur-150); }');
  // Files no branded page reads are skipped.
  assert.equal(skipReason('/* Generated by x. Do not edit here */ .a{padding:8px}'), 'generated');
  assert.equal(skipReason("import { ImageResponse } from 'next/og';"), 'drawn by Satori');
  assert.equal(skipReason('// chth-tokens: off (Excel reads this)'), 'marked chth-tokens: off');
  assert.equal(skipReason('.a { padding: 8px }'), null);
  // Observer options look like CSS but JavaScript reads them.
  assert.equal(rewrite("useInView(ref, { amount: 0.2, margin: '-80px 0px -40% 0px' })", t).text, "useInView(ref, { amount: 0.2, margin: '-80px 0px -40% 0px' })");
  // Media queries and other properties are never touched.
  assert.equal(rewrite('@media (max-width: 640px) { .b { top: 8px; } }', t).text, '@media (max-width: 640px) { .b { top: 8px; } }');
});


await test('segmented thumb on a radio group follows the label, not the span inside it', () => {
  // A radio's face is the <span> in a position:relative label, so the span's offsetLeft is 0 and
  // the label (its parent) holds the real position. A button is its own face.
  const src = readFileSync(new URL('../kit/src/ui-runtime.js', import.meta.url), 'utf8');
  const place = (kind) => {
    const props = {};
    const label = { offsetLeft: 120, offsetWidth: 64 };
    const span = { offsetLeft: 0, offsetWidth: 40, parentNode: label };
    const button = { offsetLeft: 120, offsetWidth: 64, parentNode: {} };
    const seg = {
      classList: { contains: () => true, remove() {}, add() {} },
      style: { setProperty: (k, v) => { props[k] = v; } },
      querySelector(sel) {
        if (sel === '.chth-seg__thumb') return {};
        if (sel === 'input:checked') return kind === 'radio' ? { nextElementSibling: span } : null;
        if (sel.startsWith('button.chth-seg__item.is-active')) return kind === 'button' ? button : null;
        return null;
      },
    };
    const doc = {
      readyState: 'complete', documentElement: { lang: 'en' }, addEventListener() {},
      querySelectorAll: (sel) => (sel === '[data-chth-seg]' ? [seg] : []),
    };
    new Function('window', 'document', 'requestAnimationFrame', 'getComputedStyle', src)({ matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} }, doc, (f) => f(), () => ({ direction: 'ltr' }));
    return props;
  };
  assert.deepEqual(place('radio'), { '--chth-seg-x': '120px', '--chth-seg-w': '64px' });
  assert.deepEqual(place('button'), { '--chth-seg-x': '120px', '--chth-seg-w': '64px' });
});

await test('CHTH ID: the sign-in page is escaped, localised, and shares the phone by default', () => {
  const html = auth.loginPageHtml('fa', {
    caller: { host: 'cafe.example.com', org: 'Café <b>X</b>', kind: 'cafe', verified: true, product: 'cafe' },
    scopes: ['profile', 'email', 'phone'], hrefs: { back: 'https://cafe.example.com/', guest: 'https://cafe.example.com/menu' }, fields: { req: 'req_"1' },
    scriptNonce: 'abc', shellJs: '/*shell*/',
  });
  assert.match(html, /^<!doctype html><html lang="fa" dir="rtl" data-chth-product="cafe">/);
  assert.match(html, /name="share_phone" checked/, 'Share my verified phone is on by default');
  assert.match(html, /<script nonce="abc">\/\*shell\*\/<\/script>/);
  assert.doesNotMatch(html, /<b>X<\/b>/);
  assert.match(html, /name="req" value="req_&quot;1"/);
  assert.match(html, /name="provider" value="google"/);
  assert.match(html, /name="provider" value="telegram"/);
  assert.match(html, /ورود/);
  assert.doesNotMatch(auth.loginCardHtml('en', { caller: { host: 'gym.example', kind: 'first-party' } }), /share_phone/, 'only cafés ask for the phone');
  assert.doesNotMatch(auth.loginCardHtml('en', { caller: { host: 'c.example', kind: 'cafe' }, sharePhone: false }), /share_phone"? checked/);
  assert.doesNotMatch(auth.loginCardHtml('en', { caller: { host: 'c.example', kind: 'cafe' }, scopes: ['profile'] }), /share_phone/, 'no phone scope, no switch');
  assert.match(auth.loginCardHtml('en', { caller: { host: 'c.example', kind: 'cafe' }, scopes: ['profile', 'email'] }), /Your email, if you sign in with Google/);
  assert.doesNotMatch(auth.loginCardHtml('en', { caller: { host: 'c.example', kind: 'cafe' } }), /Your email/);
});

await test('CHTH ID: every string exists in all five languages and every state renders', () => {
  for (const [key, text] of Object.entries({ ...auth.AUTH_STRINGS, ...auth.AUTH_ERRORS })) {
    for (const { code: l } of LOCALES) assert.ok(text[l] && text[l].length > 1, `${key}.${l}`);
  }
  for (const { code: l } of LOCALES) {
    assert.equal(auth.AUTH_WORDS[l].length, 3);
    for (const code of auth.AUTH_ERROR_CODES) assert.ok(auth.describeAuthError(l, code).length > 5, `${code}.${l}`);
    for (const state of ['signin', 'approve', 'returning', 'link', 'done', 'account']) {
      const h = auth.loginCardHtml(l, {
        state, caller: { host: 'x.example' }, error: 'bot_denied', approve: { code: 'A7K', deepLink: auth.botLink('login_req1'), expiresIn: 125, pollUrl: '/auth/poll' },
        returning: { name: 'Aria Zand', via: 'telegram', handle: '@aria' }, link: { google: true, telegram: false, mergeAvailable: true }, account: { name: 'Aria Zand' },
      });
      assert.match(h, /chth-auth__title/);
    }
  }
  assert.equal(auth.describeAuthError('en', 'nope'), auth.describeAuthError('en', 'oauth_failed'));
  assert.equal(auth.botLink('login_x'), 'https://t.me/chththcbot?start=login_x');
  assert.match(auth.loginCardHtml('en', { state: 'approve', approve: { code: 'A7K', deepLink: 'x', expiresIn: 125 } }), /data-countdown="125">2:05</);
});

await test('CHTH ID: signing in never turns notifications on', () => {
  const login = auth.loginCardHtml('en', { caller: { host: 'c.example', kind: 'cafe' } });
  assert.match(login, /never turns on notifications/);
  const linked = auth.notifyOptInCardHtml('en', { linked: true, handle: '@aria', org: 'Rose Café', rows: auth.notifyRows('cafe', 'en', 'Rose Café'), preview: { text: 'Your order is ready' } });
  assert.doesNotMatch(linked, /<input[^>]*checked/, 'every switch starts off');
  assert.match(linked, /name="allow_transactional"/);
  assert.match(linked, /Offers from Rose Café/);
  assert.match(linked, /Mute Rose Café/);
  const unlinked = auth.notifyOptInCardHtml('en', { linked: false, rows: [] });
  assert.doesNotMatch(unlinked, /type="checkbox"/);
  assert.match(unlinked, /href="https:\/\/t\.me\/chththcbot"/);
  assert.match(auth.accountMenuHtml('en', { user: { name: 'Aria', pro: true } }), /PRO/);
  assert.match(auth.accountMenuHtml('en'), /href="https:\/\/id\.chth\.wtf\/authorize"/);
  assert.match(auth.cafeReceiptTelegramCardHtml('en', { deepLink: 'https://t.me/chththcbot?start=ord_x' }), /Track this order in @chththcbot/);
});

await test('CHTH ID: the kit sign-in stylesheet and Sonar script ship in the build', () => {
  const files = build();
  assert.match(files['brand.css'], /\.chth-auth__card \{/);
  assert.ok(files['auth.js'] && files['auth-protocol.js'] && files['sonar.js']);
  new Function(SONAR_JS);
  new Function(auth.AUTH_PAGE_JS);
});

await test('CHTH ID protocol: PKCE, authorize URL, signed id_token', async () => {
  const { verifier, challenge } = await proto.pkcePair();
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(challenge, await proto.pkceChallenge(verifier));
  // RFC 7636 appendix B
  assert.equal(await proto.pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  const u = new URL(proto.authorizeUrl({ clientId: 'cafe_origin:https://c.example', redirectUri: 'https://c.example/cb', state: 's', codeChallenge: challenge, scope: ['profile', 'email'] }));
  assert.equal(u.origin, 'https://id.chth.me');
  assert.equal(u.pathname, '/authorize');
  const prefixed = new URL(proto.authorizeUrl({ idOrigin: 'https://chth.app/id', clientId: 'cafe_origin:https://c.example', redirectUri: 'https://c.example/cb', state: 's', codeChallenge: challenge }));
  assert.equal(prefixed.origin + prefixed.pathname, 'https://chth.app/id/authorize');
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('scope'), 'profile email');
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const priv = { ...(await crypto.subtle.exportKey('jwk', pair.privateKey)), kid: 'k1' };
  const pubKey = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
  const now = 1_800_000_000_000;
  const claims = { iss: proto.ID_ORIGIN, aud: 'https://c.example', sub: 'usr_01', iat: now / 1000, exp: now / 1000 + 300, nonce: 'n1' };
  const token = await proto.signIdToken(priv, claims);
  assert.deepEqual((await proto.verifyIdToken(token, { keys: [pubKey], audience: 'https://c.example', nonce: 'n1', now })).claims.sub, 'usr_01');
  const bad = (o) => proto.verifyIdToken(token, { keys: [pubKey], audience: 'https://c.example', now, ...o });
  assert.equal((await bad({ audience: 'https://evil.example' })).error, 'aud');
  assert.equal((await bad({ nonce: 'other' })).error, 'nonce');
  assert.equal((await bad({ now: now + 10 * 60_000 })).error, 'expired');
  assert.equal((await bad({ keys: [] })).error, 'signature');
  const tampered = token.replace(/\.[^.]+\./, `.${proto.b64urlEncode(new TextEncoder().encode(JSON.stringify({ ...claims, sub: 'usr_02' })))}.`);
  assert.equal((await proto.verifyIdToken(tampered, { keys: [pubKey], audience: 'https://c.example', now })).error, 'signature');
});

await test('the shared contract keeps old button classes and adds variant, tone and locale', () => {
  assert.equal(ui.buttonHtml({ label: 'Save', variant: 'primary' }), '<button type="button" class="chth-btn chth-btn--primary chth-btn--md"><span class="chth-btn__label">Save</span></button>');
  assert.match(ui.buttonHtml('fa', { label: 'ذخیره', variant: 'solid', tone: 'accent' }), /chth-btn--solid chth-btn--accent chth-btn--primary/);
  assert.match(ui.buttonHtml({ label: 'Soft', variant: 'tonal' }), /chth-btn--soft chth-btn--accent chth-btn--tonal/);
  assert.match(ui.buttonHtml({ label: 'No', variant: 'danger-ghost' }), /chth-btn--ghost chth-btn--danger chth-btn--danger-ghost/);
  assert.match(ui.buttonHtml({ label: 'Bad', invalid: true }), /aria-invalid="true"/);
  assert.equal(ui.segmentedModel('fa', { name: 'r', label: 'بازه', options: [{ value: 'w', label: 'هفته' }] }).label, 'بازه');
});

await test('Persian upload hints, avatar counts, times and the login sentence stay readable', () => {
  const hint = ui.dropzoneModel('fa', { accept: 'image/*', maxSize: 5 * 1024 * 1024 }).hint;
  assert.match(hint, /تصویر/);
  assert.doesNotMatch(hint, /IMAGE/);
  assert.match(hint, /\u2068۵ MB\u2069/);
  const group = ui.avatarGroupHtml('fa', { people: ['A', 'B', 'C'].map((name) => ({ name })), max: 2 });
  assert.match(group, /dir="ltr"[^>]*>\+۱</);
  assert.equal(ui.formatTime('18:30', 'fa'), '۱۸:۳۰');
  assert.doesNotMatch(ui.formatTime('18:30', 'fa'), /AM|PM/);
  assert.match(ui.timePickerHtml('fa', { name: 'at', value: '18:30' }), /۱۸:۳۰/);
  const linked = auth.loginCardHtml('en', {});
  assert.match(linked, /href="https:\/\/chth\.wtf\/terms\/">Terms<\/a>/);
  const bare = auth.loginCardHtml('fa', { termsHref: null, privacyHref: null });
  assert.match(bare, /شرایط استفاده و حریم خصوصی/);
  assert.doesNotMatch(bare, /href=""/);
});

await test('the new pieces follow the same contract', () => {
  assert.match(ui.checkboxHtml('en', { label: 'Remind me', name: 'r', error: 'Required' }), /aria-invalid="true"/);
  assert.match(ui.radioHtml('en', { name: 'p', label: 'Plan', value: 'pro', options: [{ value: 'free', label: 'Free' }, { value: 'pro', label: 'Pro' }] }), /value="pro" checked/);
  assert.match(ui.sliderHtml('fa', { label: 'وزن', name: 'w', min: 0, max: 100, value: 20, unit: 'kg' }), /۲۰ kg/);
  assert.match(ui.accordionHtml('en', { items: [{ id: 'a', title: 'One', body: '<p>Hi</p>', open: true }] }), /<details class="chth-acc__item" id="a" open>/);
  assert.match(ui.paginationHtml('en', { page: 1, pages: 3, href: '/p/{page}' }), /aria-disabled="true"/);
  assert.match(ui.breadcrumbHtml('en', { items: [{ label: 'Home', href: '/' }, { label: 'Today' }] }), /aria-current="page"/);
  assert.match(ui.progressHtml('en', { value: 1, max: 4, label: 'Steps' }), /inline-size:25%/);
  assert.match(ui.comboboxHtml('en', { label: 'City', name: 'c', options: [{ value: 'a', label: 'Arak' }] }), /role="combobox"/);
  assert.match(ui.drawerHtml('en', { id: 'd', title: 'Filters', body: '<p>x</p>' }), /chth-drawer/);
  assert.match(ui.cardHtml({ title: 'A <b>', text: 'B' }), /A &lt;b&gt;/);
  assert.match(ui.tableHtml('en', { caption: 'Sets', columns: [{ key: 'n', label: 'Name' }], rows: [{ n: 'Squat' }] }), /<td>Squat<\/td>/);
  assert.match(ui.noticeHtml('en', { tone: 'danger', title: 'Down', text: 'Try again' }), /role="alert"/);
  assert.match(ui.dateRangeHtml('en', { label: 'When', start: { name: 'from', value: '2026-01-01' }, end: { name: 'to' } }), /name="from"/);
});

await test('React wrappers render the models cafe used to rebuild', async () => {
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const kit = await import('../kit/src/react.js');
  const html = renderToStaticMarkup(React.createElement(kit.Stepper, { locale: 'fa', value: 8, min: 1, max: 12, label: 'تکرار' }));
  assert.match(html, /data-chth-stepper/);
  assert.match(html, /aria-label="کم کردن تکرار"/);
  const sw = renderToStaticMarkup(React.createElement(kit.Switch, { label: 'Sounds', checked: true }));
  assert.match(sw, /role="switch"/);
  const seg = renderToStaticMarkup(React.createElement(kit.Segmented, { name: 'r', label: 'Range', options: [{ value: 'w', label: 'Week' }], value: 'w' }));
  assert.match(seg, /role="radiogroup"/);
  const empty = renderToStaticMarkup(React.createElement(kit.EmptyState, { title: 'None', action: { label: 'Add', href: '/new' } }));
  assert.match(empty, /chth-empty__action/);
  const av = renderToStaticMarkup(React.createElement(kit.Avatar, { name: 'Cheth Ober' }));
  assert.match(av, /CO/);
});

console.log(`kit: ${passed} passed`);
