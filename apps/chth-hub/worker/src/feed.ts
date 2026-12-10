// Reading a repository's GitHub releases, from the REST API or, when that is rate limited, from
// the releases Atom feed, and turning their notes into plain text for a Telegram post.

export interface Release { tag: string; url: string; notes: string }

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] !== '#') return entities[e.toLowerCase()] ?? m;
  const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
});

const tidy = (lines: string[]) => lines.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** A bullet without the commit hash goreleaser and GitHub put first, or the PR number last. */
const bullet = (s: string) => `• ${s.replace(/^[0-9a-f]{7,40}:?\s+/, '').replace(/\s*\(#\d+\)$/, '').trim()}`;

/** Release notes written in Markdown, as plain text: headings end in a colon, lists get bullets. */
export function mdToText(md: string): string {
  const out: string[] = [];
  for (const raw of String(md ?? '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const line = raw.replace(/\s*\[[^\]]*→\]\([^)]*\)/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/`/g, '');
    const heading = /^#{1,6}\s+(.*)$/.exec(line) ?? /^(?:\*\*|__)?([^•\-*].*?)(?:\*\*|__)?$/.exec(/^(\*\*|__).+\1$/.test(raw.trim()) ? raw.trim() : '');
    if (heading) {
      const title = heading[1].replace(/(\*\*|__)/g, '').replace(/:$/, '').trim();
      if (title && !/^(changelog|what's changed)$/i.test(title)) out.push('', `${title}:`);
    } else if (/^\s*[-*+]\s+/.test(line)) out.push(bullet(line.replace(/^\s*[-*+]\s+/, '')));
    else if (/^\s+\S/.test(line) && out.length && out[out.length - 1].startsWith('•')) out[out.length - 1] += ` ${line.trim()}`; // a wrapped line
    else out.push(line.trim());
  }
  return tidy(out);
}

/** Release notes as GitHub renders them (the Atom feed's HTML), as plain text. */
export function htmlToText(html: string): string {
  const text = String(html ?? '').replace(/\s*[\r\n]\s*/g, ' ')
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_, t: string) => (/^\s*(changelog|what's changed)\s*$/i.test(t.replace(/<[^>]+>/g, '')) ? '\n' : `\n\u0001${t.trim()}:\n`))
    .replace(/<li[^>]*>\s*/gi, '\n• ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|ul|ol|div|pre|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  // Source line breaks mean nothing in HTML: a blank line is kept only above a heading.
  const lines = decode(text).split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  return tidy(lines.map((l) => (l.startsWith('• ') ? bullet(l.slice(2)) : l.replace(/^\u0001/, '\n'))));
}

/** The releases in a GET /repos/{repo}/releases response, newest first. Drafts are left out. */
export function parseApi(json: unknown): Release[] {
  if (!Array.isArray(json)) return [];
  return (json as Record<string, unknown>[])
    .filter((r) => r && typeof r.tag_name === 'string' && !r.draft)
    .map((r) => ({ tag: r.tag_name as string, url: String(r.html_url ?? ''), notes: mdToText(String(r.body ?? '')) }));
}

/** The releases in a releases.atom feed, newest first. */
export function parseAtom(xml: string): Release[] {
  const out: Release[] = [];
  for (const [, entry] of String(xml ?? '').matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const url = decode(/<link[^>]*\shref="([^"]+)"/.exec(entry)?.[1] ?? '');
    const m = /\/releases\/tag\/([^/?#]+)$/.exec(url);
    if (!m) continue;
    const content = /<content[^>]*>([\s\S]*?)<\/content>/.exec(entry)?.[1] ?? '';
    out.push({ tag: decodeURIComponent(m[1]), url, notes: htmlToText(decode(content)) });
  }
  return out;
}

/**
 * The product and version a tag names: `v1.2.3` is the repository's own product, and
 * `chthvpnbot-v1.2.3` is that bot in a repository of several. Other tags are not releases to post.
 */
export function parseTag(tag: string, repoProduct: string): { product: string; version: string } | null {
  const m = /^(?:([a-z][a-z0-9]{0,39})-)?(v\d+\.\d+\.\d+)$/.exec(tag);
  return m ? { product: m[1] ?? repoProduct, version: m[2] } : null;
}
