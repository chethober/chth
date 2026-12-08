// Packages a built tenant-node (`pnpm build`) into release/ for BYOC deployment by chht.me/id:
//   release/manifest.json
//   release/server.js
//   release/assets/*
//   release/demo.sql

import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
process.chdir(root);

if (!existsSync('dist/index.html')) {
  throw new Error('Run `pnpm build` first before packaging a tenant release.');
}

const config = JSON.parse(
  readFileSync('wrangler.jsonc', 'utf8')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n'),
);
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const git = (...args) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};
const commit = process.env.GITHUB_SHA || git('rev-parse', 'HEAD') || 'local';
const builtAt = new Date().toISOString();
const version =
  (process.env.RELEASE_VERSION ?? '').replace(/^v/, '') ||
  `${pkg.version}-${builtAt.slice(0, 10).replaceAll('-', '')}.${commit.slice(0, 7)}`;

const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  webmanifest: 'application/manifest+json',
  txt: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  woff2: 'font/woff2',
};

const CONFIG_FILES = new Set(['_redirects', '_headers', '.assetsignore']);

rmSync('release', { recursive: true, force: true });
mkdirSync('release', { recursive: true });
cpSync('dist', 'release/assets', { recursive: true });

const assets = {};
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

for (const file of walk('dist')) {
  const path = '/' + relative('dist', file).split(sep).join('/');
  if (CONFIG_FILES.has(path.slice(1))) continue;
  const contents = readFileSync(file);
  const ext = extname(file).slice(1);
  // Deterministic 32-hex asset hash compatible with CF assets upload session
  const hash = createHash('sha256').update(contents.toString('base64') + ext).digest('hex').slice(0, 32);
  assets[path] = {
    hash,
    size: contents.length,
    contentType: TYPES[ext.toLowerCase()] || 'application/octet-stream',
  };
}

const worker = await build({
  entryPoints: [config.main],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  conditions: ['workerd', 'worker', 'browser'],
  loader: { '.sql': 'text' },
  minify: true,
  write: false,
});

writeFileSync('release/server.js', worker.outputFiles[0].contents);
cpSync('src/db/tenant-schema.sql', 'release/demo.sql');

const manifest = {
  name: config.name,
  version,
  commit,
  builtAt,
  mainModule: 'server.js',
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags || [],
  runWorkerFirst: config.assets?.run_worker_first === true,
  crons: config.triggers?.crons || [],
  demoSql: 'demo.sql',
  assets,
};

writeFileSync('release/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `Packaged tenant-node ${version}: ${Object.keys(assets).length} assets, Worker ${(worker.outputFiles[0].contents.length / 1024).toFixed(1)} KiB.`,
);
