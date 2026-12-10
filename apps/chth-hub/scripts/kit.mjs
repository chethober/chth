// Builds the CHTH kit (kit/dist) and copies it into wtf/ (next to hub/ in this monorepo) and every
// CHTH repo checked out next to the monorepo.
//
//   node scripts/kit.mjs build          build kit/dist only
//   node scripts/kit.mjs sync [--root ../..] [--check]
//
// The public repos get vendored, generated copies (marked "do not edit") so they build on their
// own, without access to this private repo. --check fails when a repo's copy is out of date.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The monorepo (hub/ and wtf/), and the folder its checkout sits in, next to the other CHTH repos.
const MONO = resolve(HUB, '..');
const KIT = join(HUB, 'kit');
const DIST = join(KIT, 'dist');
const read = (p) => readFileSync(p, 'utf8');

const HEADER = {
  js: '// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.\n',
  css: '/* Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync. */\n',
};

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** tokens.css: the tokens as --chth-* variables and the per-product accents, without components. */
export function tokensCss(tokens) {
  const lines = [':root {'];
  for (const [k, v] of Object.entries(tokens.color)) lines.push(`  --chth-${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(tokens.font)) lines.push(`  --chth-font-${k}: ${v};`);
  for (const [k, v] of Object.entries(tokens.radius)) lines.push(`  --chth-radius-${k}: ${v};`);
  // The shared scales: --chth-space-16, --chth-text-14, --chth-dur-200, --chth-shadow-md, --chth-ease-out, --chth-z-toast.
  for (const [group, prefix] of [['space', 'space-'], ['text', 'text-'], ['shadow', 'shadow-'], ['duration', 'dur-'], ['motion', ''], ['z', 'z-']]) {
    for (const [k, v] of Object.entries(tokens[group] ?? {})) lines.push(`  --chth-${prefix}${kebab(k)}: ${v};`);
  }
  // Soft tints of the status colours and the accent, for badges, icons and highlighted rows.
  for (const k of ['success', 'warning', 'danger', 'telegram']) lines.push(`  --chth-${k}-soft: color-mix(in srgb, var(--chth-${k}) 16%, transparent);`);
  for (const [id, p] of Object.entries(tokens.products)) {
    for (const [k, v] of Object.entries(p)) if (typeof v === 'string') lines.push(`  --chth-${id}-${kebab(k)}: ${v};`);
  }
  lines.push('  --chth-product-accent: var(--chth-accent);');
  lines.push('  --chth-product-accent-hover: var(--chth-accent-hover);');
  lines.push('  --chth-product-on-accent: var(--chth-on-accent);');
  lines.push('  --chth-product-accent-soft: color-mix(in srgb, var(--chth-product-accent) 14%, transparent);');
  // Canonical type scale (xs…3xl). The numbered --chth-text-* steps stay as deprecated aliases.
  for (const [k, v] of Object.entries(tokens.primitive?.type ?? {})) lines.push(`  --chth-type-${k}: ${v};`);
  // Component tokens (button heights, field, focus ring). Sites may still override --chth-btn-radius and friends.
  const emit = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj ?? {})) {
      const name = `${prefix}${kebab(k)}`;
      if (v && typeof v === 'object') emit(v, `${name}-`);
      else lines.push(`  --chth-${name}: ${v};`);
    }
  };
  emit(tokens.component, '');
  lines.push('}', '');
  for (const id of Object.keys(tokens.products)) {
    lines.push(`[data-chth-product="${id}"] {`,
      `  --chth-product-accent: var(--chth-${id}-accent);`,
      `  --chth-product-accent-hover: var(--chth-${id}-accent-hover);`,
      `  --chth-product-on-accent: var(--chth-${id}-on-accent);`,
      '  --chth-product-accent-soft: color-mix(in srgb, var(--chth-product-accent) 14%, transparent);', '}', '');
  }
  // Light pages: the same roles in their light values, chosen (data-theme) or from the system.
  const light = [];
  for (const [k, v] of Object.entries(tokens.colorLight ?? {})) light.push(`--chth-${kebab(k)}: ${v};`);
  for (const [id, p] of Object.entries(tokens.products)) {
    for (const [k, v] of Object.entries(p.light ?? {})) light.push(`--chth-${id}-${kebab(k)}: ${v};`);
  }
  if (light.length) {
    lines.push(':root[data-theme="light"] {', ...light.map((l) => `  ${l}`), '}');
    lines.push('@media (prefers-color-scheme: light) {', '  :root:not([data-theme]) {', ...light.map((l) => `    ${l}`), '  }', '}', '');
  }
  lines.push('/* Persian and Arabic pages use the RTL font wherever the brand sans font is used. */',
    ':root:lang(fa), :root:lang(ar), [dir="rtl"] { --chth-font-sans: var(--chth-font-rtl); --chth-font-display: var(--chth-font-rtl); }', '');
  lines.push(fontFaces());
  return lines.join('\n');
}

/** Self-hosted Vazirmatn (Arabic + Latin subsets). Relative to brand.css / tokens.css. */
function fontFaces() {
  const dir = join(KIT, 'brand/fonts');
  if (!existsSync(dir)) return '';
  const ranges = {
    arabic: 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200D',
    latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF',
  };
  const faces = ['/* Vazirmatn, self-hosted (OFL). Arabic covers Persian; Latin covers mixed strings. */'];
  for (const subset of ['arabic', 'latin']) for (const weight of [400, 600, 700]) {
    const file = `vazirmatn-${subset}-${weight}.woff2`;
    if (!existsSync(join(dir, file))) continue;
    faces.push(`@font-face{font-family:'Vazirmatn';font-style:normal;font-weight:${weight};font-display:swap;src:url("fonts/${file}") format("woff2");unicode-range:${ranges[subset]};}`);
  }
  return faces.length > 1 ? `${faces.join('\n')}\n` : '';
}

const writeOut = (path, body) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body); };

/** brand.css: tokens.css, then the shared components. */
export function brandCss(tokens) {
  return tokensCss(tokens) + '\n' + read(join(KIT, 'brand/components.css'));
}

export function brandJs(tokens, css, logo) {
  return `${HEADER.js}// The CHTH brand: tokens, the logo mark and the brand stylesheet, from kit/brand.

export const BRAND = ${JSON.stringify(tokens, null, 2)};

/** The logo mark as inline SVG (fill: currentColor). */
export const LOGO_SVG = ${JSON.stringify(logo.trim())};

/** brand.css as a string, for pages rendered without a bundler. */
export const BRAND_CSS = ${JSON.stringify(css)};

/** A product's accent colors (cafe, gym, shop, hub), or the brand accent. */
export function productTheme(id) {
  const p = BRAND.products[id];
  return p ?? { accent: BRAND.color.accent, accentHover: BRAND.color.accentHover, onAccent: BRAND.color.onAccent };
}
`;
}

/** Builds kit/dist and returns its files as { name: contents }. */
export function build() {
  const tokens = JSON.parse(read(join(KIT, 'brand/tokens.json')));
  delete tokens.$comment;
  const logo = read(join(KIT, 'brand/logo-mark.svg'));
  const css = brandCss(tokens);
  const files = {
    'brand.css': HEADER.css + css,
    // Only the variables, for pages that use the tokens without the shell (chth.wtf's desktop).
    'tokens.css': HEADER.css + tokensCss(tokens),
    'brand.js': brandJs(tokens, css, logo),
    'logo-mark.svg': logo,
  };
  for (const name of readdirSync(join(KIT, 'src'))) files[name] = (/\.(js|ts)$/.test(name) ? HEADER.js : '') + read(join(KIT, 'src', name));
  for (const name of readdirSync(join(KIT, 'types'))) files[name] = HEADER.js + read(join(KIT, 'types', name));
  // The browser side of the shell as a string, for pages that inline it (and hash it for a CSP).
  // Both browser scripts (the shell, then the content pieces) as one string, to inline in a <script>.
  const runtime = read(join(KIT, 'src/shell-runtime.js')) + '\n' + read(join(KIT, 'src/ui-runtime.js'));
  files['shell-script.js'] = `${HEADER.js}// shell-runtime.js and ui-runtime.js as a string, to inline in a <script>.\nexport const SHELL_JS = ${JSON.stringify(runtime)};\n`;
  files['shell-script.d.ts'] = `${HEADER.js}export const SHELL_JS: string;\n`;
  const fontsDir = join(KIT, 'brand/fonts');
  if (existsSync(fontsDir)) for (const name of readdirSync(fontsDir)) files[`fonts/${name}`] = readFileSync(join(fontsDir, name));
  mkdirSync(DIST, { recursive: true });
  for (const [name, body] of Object.entries(files)) writeOut(join(DIST, name), body);
  return files;
}

const BOT_FILES = ['products.js', 'hub.js'];

/** kit/flags as it is, byte for byte (the Persian flag is a PNG): the images and their license. */
function flagFiles() {
  const dir = join(KIT, 'flags');
  return Object.fromEntries(readdirSync(dir).sort().map((name) => [name, readFileSync(join(dir, name))]));
}

/**
 * Where each repo takes the kit. `files` picks dist files (all when omitted); `rename` maps a
 * dist name to the name written (the shop backend is CommonJS, so it gets .mjs).
 */
function targets(root) {
  const list = [
    { repo: 'chth.cafe', dir: 'src/chth-kit' },
    { repo: 'chth.gym', dir: 'src/chth-kit' },
    { repo: 'chth.shop', dir: 'frontend/chth-kit' },
    { repo: 'chth.shop', dir: 'backend/src/chth-kit', files: ['hub.js'], rename: { 'hub.js': 'hub.mjs' } },
    // chth.wtf (wtf/ in this monorepo) is static (no server), so it takes everything but the signed hub client.
    { repo: 'wtf', mono: true, dir: 'lib/chth-kit', exclude: ['hub.js', 'hub.d.ts'] },
    // The switcher's flags (kit/flags) as static files each site serves; it passes their URL as
    // flagBase. The café's control plane serves dist/ (from public/) under /assets.
    { repo: 'chth.gym', dir: 'public/chth-flags', flags: true },
    { repo: 'chth.cafe', dir: 'public/chth-flags', flags: true },
    { repo: 'chth.shop', dir: 'frontend/public/chth-flags', flags: true },
    // CHTH ID (id/ in this monorepo) serves them from its assets.
    { repo: 'hub', mono: true, dir: 'id/public/chth-flags', flags: true },
  ];
  const bots = join(root, 'bots');
  if (existsSync(bots)) {
    for (const bot of readdirSync(bots).sort()) {
      if (!existsSync(join(bots, bot, 'tgcloud/lib/tips.js'))) continue;
      // Flat in lib/ (as chth_products.js, chth_hub.js): some bots' tests expect no subfolders.
      list.push({ repo: 'bots', dir: `${bot}/tgcloud/lib`, files: BOT_FILES, rename: { 'products.js': 'chth_products.js', 'hub.js': 'chth_hub.js' } });
      list.push({ repo: 'bots', dir: `${bot}/tgcloud/lib`, template: bot });
    }
  }
  return list;
}

function botTemplates(bot) {
  const t = (name) => read(join(KIT, 'templates/bots', name));
  let secrets = t('hub_secrets.example.js').replace('__BOT__', bot);
  // The VPN bot also syncs with the xtune community directory.
  if (bot === 'chthvpnbot') {
    secrets += `// The xtune community directory (github.com/chethober/xtune, community/): its address and the\n`
      + `// Worker's BOT_KEY. CI writes them from XTUNE_DIRECTORY_URL and CHTHVPNBOT_DIRECTORY_KEY. Empty\n`
      + `// switches the sync off.\n`
      + `export const DIRECTORY_URL = '';\n`
      + `export const DIRECTORY_KEY = '';\n`;
  }
  const files = {
    'tips.js': HEADER.js + t('tips.js'),
    'report.js': HEADER.js + t('report.js'),
    'hub_command.js': HEADER.js + t('hub_command.js'),
    'hub_admin_kit.js': HEADER.js + t('hub_admin_kit.js'),
    // Next to the bot's other *.example.js files, outside tgcloud/ so it's never deployed.
    '../../hub_secrets.example.js': secrets,
  };
  // Mini App front-ends (music, secretary) share CHTH design tokens.
  if (bot === 'chthmusicbot' || bot === 'chthgrambot') {
    files['../../web/miniapp.css'] = HEADER.css + t('miniapp.css');
  }
  return files;
}

const digest = (files) => createHash('sha256').update(JSON.stringify(Object.entries(files).sort())).digest('hex').slice(0, 16);

export function sync({ root = resolve(MONO, '..'), mono = MONO, check = false, local = false, log = console.log } = {}) {
  const dist = build();
  const stale = [];
  const downstream = [];
  for (const target of targets(root)) {
    const repo = join(target.mono ? mono : root, target.repo);
    if (!existsSync(repo)) { log(`skip ${target.repo} (not ${target.mono ? 'in the monorepo' : 'checked out next to chth.hub'})`); continue; }
    let files;
    if (target.template) files = botTemplates(target.template);
    else if (target.flags) files = flagFiles();
    else {
      const names = (target.files ?? Object.keys(dist)).filter((n) => !target.exclude?.includes(n));
      files = Object.fromEntries(names.map((n) => [target.rename?.[n] ?? n, dist[n]]));
      if (target.rename) for (const [from, to] of Object.entries(target.rename)) {
        // The renamed module imports siblings by their .js names; none of the renamed files do.
        files[to] = files[to].replaceAll(`./${from}`, `./${to}`);
      }
      // tgcloud deploys every file under tgcloud/, so bots get JavaScript only.
      if (!target.dir.includes('tgcloud/')) files['VERSION'] = `${digest(files)}\n`;
    }
    const dir = join(repo, target.dir);
    mkdirSync(dir, { recursive: true });
    for (const [name, body] of Object.entries(files)) {
      const path = join(dir, name);
      const exists = existsSync(path) && statSync(path).isFile();
      // Flag files are bytes (Buffer); everything else is text
      if (exists && (Buffer.isBuffer(body) ? readFileSync(path).equals(body) : read(path) === body)) continue;
      (target.mono ? stale : downstream).push(relative(target.mono ? mono : root, path));
      if (!check) writeOut(path, body);
    }
  }
  if (check && downstream.length) {
    log(`${local ? 'Downstream copies not updated yet (this check does not fail for them)' : 'Out of date with the kit'}:\n  ${downstream.join('\n  ')}\nRun npm run sync in the consumer repos when that migration starts.`);
  }
  if (check && stale.length) {
    log(`Out of date with the kit:\n  ${stale.join('\n  ')}\nRun npm run sync.`);
    return false;
  }
  if (check && downstream.length && !local) return false;
  const wrote = [...stale, ...downstream];
  log(wrote.length && !check ? `Updated ${wrote.length} file(s):\n  ${wrote.join('\n  ')}` : (check ? 'In-repo kit copies are up to date.' : 'Everything is up to date.'));
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  const rootArg = args.indexOf('--root'); // where the other repos are; wtf/ is always next to hub/
  const root = rootArg >= 0 ? resolve(args[rootArg + 1]) : undefined;
  if (cmd === 'build') { build(); console.log('Built kit/dist.'); }
  else if (cmd === 'sync') process.exitCode = sync({ root, check: args.includes('--check'), local: args.includes('--local') }) ? 0 : 1;
  else { console.error('Usage: node scripts/kit.mjs build | sync [--root <dir>] [--check] [--local]'); process.exitCode = 2; }
}
