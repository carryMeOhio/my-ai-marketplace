// Writes public/data/index.json and public/feed.xml from the repository one level up.
// Fails (exit 1) on malformed frontmatter or manifests, so CI catches them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFeed, buildIndex } from './indexer.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const publicDir = resolve(here, '..', 'public');

const { index, errors } = buildIndex(repoRoot, { siteUrl: process.env.SITE_URL || undefined });
if (errors.length) {
  console.error('Catalog has problems:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}

mkdirSync(join(publicDir, 'data'), { recursive: true });
writeFileSync(join(publicDir, 'data', 'index.json'), JSON.stringify(index));
writeFileSync(join(publicDir, 'feed.xml'), buildFeed(index));
console.log(`Indexed ${index.items.length} items from ${Object.keys(index.plugins).length} plugins (${index.changes.length} changes).`);
