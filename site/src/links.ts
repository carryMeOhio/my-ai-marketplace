// Links inside a repo Markdown file are relative to that file on GitHub. On the site they would
// point nowhere, so the detail page resolves them to repo paths and sends them to the right place.

/**
 * Resolve a link written in the repo file `fromFile` to a repo path.
 * Null for absolute URLs, same-page anchors and root-relative paths, which are left as written.
 */
export function resolveRepoLink(href: string, fromFile: string): { path: string; hash: string } | null {
  if (!href || href.startsWith('#') || href.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
  const url = new URL(href, 'https://repo.invalid/' + fromFile);
  const path = decodeURIComponent(url.pathname.slice(1)).replace(/\/+$/, '');
  return path ? { path, hash: url.hash } : null;
}
