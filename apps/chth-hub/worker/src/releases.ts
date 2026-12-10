// Release posts: every 15 minutes the hub reads the GitHub releases of the repositories in
// RELEASE_REPOS and the bot posts each new one to the updates channel (RELEASE_CHANNEL). The
// repositories are public and only publish a release, so nothing is configured in them. A
// release is posted once; the first time a product is seen, only its latest release is posted.

import { PRODUCTS } from '../../kit/src/products.js';
import type { Env } from './env';
import { parseApi, parseAtom, parseTag, type Release } from './feed';
import { getState, setState } from './state';
import { esc, notifyAdmins, tg } from './telegram';

const MAX_NOTES = 3200; // Telegram allows 4096 characters a message
const MAX_SEEN = 400;

interface RepoState { etag?: string; seen: string[]; failed?: string }

/** RELEASE_REPOS as [repository, the product its plain `vX.Y.Z` tags belong to] pairs. */
export function releaseRepos(env: Env): [string, string][] {
  try {
    return Object.entries(JSON.parse(env.RELEASE_REPOS || '{}') as Record<string, unknown>)
      .filter(([repo, product]) => /^[\w.-]+\/[\w.-]+$/.test(repo) && typeof product === 'string' && /^[a-z][a-z0-9]{0,39}$/.test(product)) as [string, string][];
  } catch {
    return [];
  }
}

export function releaseText(repo: string, product: string, version: string, release: Release): string {
  const known = PRODUCTS.find((p) => p.id === product);
  const title = `<a href="${esc(known?.url ?? `https://github.com/${repo}`)}">${esc(known?.name.en ?? product)}</a>`;
  const lines = [`${known?.ico ?? '🚀'} <b>${title}</b> · <code>${esc(version)}</code>`];
  let notes = release.notes;
  if (notes.length > MAX_NOTES) notes = `${notes.slice(0, MAX_NOTES).replace(/\n[^\n]*$/, '')}\n…`;
  if (notes) lines.push('', esc(notes));
  if (/^https:\/\/github\.com\/[^\s"<>]+$/.test(release.url)) lines.push('', `<a href="${esc(release.url)}">Details</a>`);
  return lines.join('\n');
}

/** A repository's latest releases, newest first; null when nothing changed or GitHub can't be read. */
async function fetchReleases(env: Env, repo: string, state: RepoState): Promise<Release[] | null> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'chth-hub' };
  if (state.etag) headers['If-None-Match'] = state.etag;
  // Optional: a token lifts the low rate limit Workers share. Public repositories need none.
  if (typeof env.GITHUB_TOKEN === 'string' && env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, { headers });
    if (res.status === 304) return null;
    if (res.ok) {
      state.etag = res.headers.get('ETag') ?? undefined;
      return parseApi(await res.json());
    }
    // Rate limited or refused: the Atom feed has the same releases.
    const feed = await fetch(`https://github.com/${repo}/releases.atom`, { headers: { 'User-Agent': 'chth-hub' } });
    if (feed.ok) return parseAtom(await feed.text());
    console.warn(`releases: ${repo} answered HTTP ${res.status}, its feed HTTP ${feed.status}`);
  } catch (e) {
    console.warn(`releases: ${repo} could not be read`, (e as Error).message);
  }
  return null;
}

async function pollRepo(env: Env, channel: string | number, repo: string, repoProduct: string) {
  const key = `releases:${repo}`;
  let state: RepoState = { seen: [] };
  try { state = { ...state, ...JSON.parse((await getState(env, key)) ?? '{}') }; } catch { /* start over */ }
  if (!Array.isArray(state.seen)) state.seen = [];
  const releases = await fetchReleases(env, repo, state);
  if (!releases) return;

  const seen = new Set(state.seen);
  const known = new Set(state.seen.map((tag) => parseTag(tag, repoProduct)?.product));
  const introduced = new Set<string>();
  const toPost: { tag: string; product: string; version: string; release: Release }[] = [];
  for (const release of releases) { // newest first
    const parsed = parseTag(release.tag, repoProduct);
    if (!parsed || seen.has(release.tag)) continue;
    // A product the hub meets for the first time: its latest release only, not its history.
    if (known.has(parsed.product) || !introduced.has(parsed.product)) toPost.push({ tag: release.tag, ...parsed, release });
    else seen.add(release.tag);
    introduced.add(parsed.product);
  }
  let failed: string | undefined;
  for (const item of toPost.reverse()) { // oldest first
    const sent = failed ? null : await tg(env, 'sendMessage', {
      chat_id: channel, text: releaseText(repo, item.product, item.version, item.release),
      parse_mode: 'HTML', link_preview_options: { is_disabled: true },
    });
    if (sent) seen.add(item.tag);
    else failed ??= item.tag;
  }
  if (failed && state.failed !== failed) {
    await notifyAdmins(env, `📣 <b>Release post failed</b> for <code>${esc(failed)}</code> (${esc(repo)}).\nIs the bot an admin of ${esc(channel)} with the right to post? It is tried again every 15 minutes.`);
  }
  // A failed post is tried again on the next run, so that run must read the list again.
  await setState(env, key, JSON.stringify({ etag: failed ? undefined : state.etag, seen: [...seen].slice(-MAX_SEEN), failed } satisfies RepoState));
}

export async function pollReleases(env: Env) {
  const name = String(env.RELEASE_CHANNEL ?? '').trim();
  if (!name) return;
  // A public channel is "@name"; a private one is its numeric id (-100…).
  const channel = /^-?\d+$/.test(name) ? Number(name) : name;
  for (const [repo, product] of releaseRepos(env)) {
    try { await pollRepo(env, channel, repo, product); } catch (e) { console.error(`releases: ${repo} failed`, e); }
  }
}
