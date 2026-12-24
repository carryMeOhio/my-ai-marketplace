// Builds the catalog data for the site from the marketplace files and git history.
// Pure functions live here so they can be tested; build-index.mjs does the I/O.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { parse as parseYaml } from 'yaml';

export const TYPES = ['plugin', 'skill', 'agent', 'command', 'hook', 'mcp'];

/** Split a Markdown file into YAML frontmatter and body. Throws on malformed YAML. */
export function splitFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data = parseYaml(m[1]) ?? {};
  if (typeof data !== 'object' || Array.isArray(data)) throw new Error('frontmatter is not a key/value map');
  return { data, body: text.slice(m[0].length) };
}

const toPosix = (p) => p.split(sep).join(posix.sep);
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const listDir = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : []);

/** README.md in a folder as { path, text } for the detail page, frontmatter dropped. Null when there is none. */
function readmeIn(dir, repoRoot) {
  const file = join(dir, 'README.md');
  if (!existsSync(file)) return null;
  const source = readFileSync(file, 'utf8');
  let text = source;
  try {
    text = splitFrontmatter(source).body;
  } catch {} // a README is prose; show it as written rather than fail the build
  return { path: toPosix(relative(repoRoot, file)), text: text.trim() };
}

/** Every file under a plugin, relative to the plugin root, skipping VCS and OS noise. */
export function walkFiles(root, dir = root) {
  const out = [];
  for (const name of listDir(dir)) {
    if (name === '.git' || name === '.DS_Store' || name === 'node_modules') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(root, full));
    else out.push(toPosix(relative(root, full)));
  }
  return out;
}

/** Last commit and full history for a repo path. Empty when git is unavailable. */
export function gitHistory(repoRoot, path) {
  try {
    const out = execFileSync('git', ['log', '--format=%H%x09%aI%x09%an%x09%s', '--', path], { cwd: repoRoot, encoding: 'utf8' });
    return out.split('\n').filter(Boolean).map((line) => {
      const [sha, date, author, ...subject] = line.split('\t');
      return { sha, date, author, subject: subject.join('\t') };
    });
  } catch {
    return [];
  }
}

/** owner/name of the GitHub repo, from Actions env or the origin remote. */
export function repoSlug(repoRoot, env = process.env) {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: repoRoot, encoding: 'utf8' }).trim();
    const m = /github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/.exec(url);
    if (m) return m[1];
  } catch {}
  return 'OWNER/REPO';
}

function markdownItems(type, dir, plugin, repoRoot, errors, nameOf) {
  const items = [];
  for (const entry of listDir(dir)) {
    const file = nameOf(join(dir, entry), entry);
    if (!file) continue;
    const rel = toPosix(relative(repoRoot, file.path));
    const source = readFileSync(file.path, 'utf8');
    let fm;
    try {
      fm = splitFrontmatter(source);
    } catch (e) {
      errors.push(`${rel}: malformed frontmatter (${e.message})`);
      continue;
    }
    const name = String(fm.data.name ?? file.stem);
    const description = fm.data.description == null ? '' : String(fm.data.description).trim();
    if (!description) errors.push(`${rel}: frontmatter has no description`);
    items.push({ type, name: type === 'command' ? '/' + name : name, plugin, description, body: fm.body.trim(), source, path: rel });
  }
  return items;
}

/** Read one plugin directory into catalog items. */
export function readPlugin(repoRoot, entry, errors) {
  const root = join(repoRoot, entry.source);
  const plugin = entry.name;
  const manifestFile = join(root, '.claude-plugin', 'plugin.json');
  let manifest = {};
  if (existsSync(manifestFile)) {
    try {
      manifest = readJson(manifestFile);
    } catch (e) {
      errors.push(`${toPosix(relative(repoRoot, manifestFile))}: invalid JSON (${e.message})`);
    }
  }
  const relRoot = toPosix(relative(repoRoot, root));
  const items = [{ type: 'plugin', name: plugin, plugin, description: String(entry.description ?? manifest.description ?? '').trim(), body: '', source: '', path: relRoot, readmeDoc: readmeIn(root, repoRoot) }];
  if (!items[0].description) errors.push(`${relRoot}: plugin has no description in marketplace.json or plugin.json`);

  items.push(...markdownItems('skill', join(root, 'skills'), plugin, repoRoot, errors, (full, name) => {
    const path = join(full, 'SKILL.md');
    return existsSync(path) ? { path, stem: name } : null;
  }));
  for (const [type, folder] of [['agent', 'agents'], ['command', 'commands']]) {
    items.push(...markdownItems(type, join(root, folder), plugin, repoRoot, errors, (full, name) => (name.endsWith('.md') ? { path: full, stem: name.slice(0, -3) } : null)));
  }

  const hooksFile = join(root, 'hooks', 'hooks.json');
  if (existsSync(hooksFile)) {
    const rel = toPosix(relative(repoRoot, hooksFile));
    try {
      const source = readFileSync(hooksFile, 'utf8');
      const json = JSON.parse(source);
      for (const [event, groups] of Object.entries(json.hooks ?? {})) {
        for (const group of groups ?? []) {
          const cmds = (group.hooks ?? []).map((h) => h.command ?? h.prompt ?? h.type).filter(Boolean);
          const name = group.matcher ? `${event} · ${group.matcher}` : event;
          const description = String(json.description ?? `Runs on ${event}${group.matcher ? ` for ${group.matcher}` : ''}: ${cmds.join('; ')}`);
          items.push({ type: 'hook', name, plugin, description, body: '', source, path: rel });
        }
      }
    } catch (e) {
      errors.push(`${rel}: invalid JSON (${e.message})`);
    }
  }

  const mcpFile = join(root, '.mcp.json');
  if (existsSync(mcpFile)) {
    const rel = toPosix(relative(repoRoot, mcpFile));
    try {
      const source = readFileSync(mcpFile, 'utf8');
      const servers = JSON.parse(source).mcpServers ?? {};
      for (const [name, cfg] of Object.entries(servers)) {
        const description = String(cfg.description ?? (cfg.url ? `Remote MCP server at ${cfg.url}` : `Runs ${[cfg.command, ...(cfg.args ?? [])].join(' ')}`));
        items.push({ type: 'mcp', name, plugin, description, body: '', source, path: rel });
      }
    } catch (e) {
      errors.push(`${rel}: invalid JSON (${e.message})`);
    }
  }

  // Skills are folders and may carry their own README next to SKILL.md.
  for (const it of items) if (it.type === 'skill') it.readmeDoc = readmeIn(dirname(join(repoRoot, it.path)), repoRoot);

  return {
    items: items.map((it) => ({ readmeDoc: null, ...it, category: entry.category ?? 'Uncategorized' })),
    meta: { category: entry.category ?? 'Uncategorized', readme: existsSync(join(root, 'README.md')), files: walkFiles(root), path: relRoot },
  };
}

const DAY = 24 * 60 * 60 * 1000;

/** Build the full index object. `history(path)` returns commits newest first. */
export function buildIndex(repoRoot, { history = (p) => gitHistory(repoRoot, p), slug = repoSlug(repoRoot), now = new Date(), siteUrl } = {}) {
  const errors = [];
  const marketplace = readJson(join(repoRoot, '.claude-plugin', 'marketplace.json'));
  const plugins = {};
  const items = [];
  for (const entry of marketplace.plugins ?? []) {
    if (typeof entry.source !== 'string' || !entry.source.startsWith('./')) continue; // external sources are not in this repo
    const { items: found, meta } = readPlugin(repoRoot, entry, errors);
    plugins[entry.name] = meta;
    items.push(...found);
  }

  const changes = [];
  const seen = new Set();
  for (const it of items) {
    it.id = `${it.type}:${it.plugin}:${it.name}`;
    if (seen.has(it.id)) errors.push(`duplicate catalog entry ${it.id}`);
    seen.add(it.id);
    const commits = history(it.path);
    const last = commits[0];
    it.updated = last?.date ?? null;
    it.sha = last?.sha ?? null;
    it.author = last?.author ?? null;
    it.readme = plugins[it.plugin].readme;
    const recent = last && now - new Date(last.date) < 30 * DAY;
    it.flag = recent ? (commits.length === 1 ? 'New' : 'Updated') : null;
    // Hooks and MCP servers share one file, so only the first entry from a file reports its history.
    if (it.type === 'hook' || it.type === 'mcp') {
      if (seen.has('file:' + it.path)) continue;
      seen.add('file:' + it.path);
    }
    commits.forEach((c, i) => changes.push({ date: c.date, sha: c.sha, kind: i === commits.length - 1 ? 'New' : 'Updated', id: it.id, type: it.type, name: it.name, plugin: it.plugin, summary: c.subject }));
  }
  changes.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));

  const [owner, name] = slug.split('/');
  return {
    errors,
    index: {
      generatedAt: now.toISOString(),
      marketplace: marketplace.name,
      repo: { slug, url: `https://github.com/${slug}`, pagesUrl: siteUrl ?? `https://${owner.toLowerCase()}.github.io/${name}/` },
      plugins,
      items,
      changes: changes.slice(0, 100),
    },
  };
}

const xml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

/** Atom feed of catalog changes. */
export function buildFeed(index) {
  const base = index.repo.pagesUrl;
  const entries = index.changes.slice(0, 50).map((c) => `  <entry>
    <id>${xml(`${index.repo.url}/commit/${c.sha}#${c.id}`)}</id>
    <title>${xml(`${c.kind}: ${c.name} (${c.plugin})`)}</title>
    <updated>${xml(c.date)}</updated>
    <link href="${xml(`${base}item.html?id=${encodeURIComponent(c.id)}`)}"/>
    <summary>${xml(c.summary)}</summary>
  </entry>`);
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${xml(base)}</id>
  <title>${xml(index.marketplace)}: what's new</title>
  <link href="${xml(base)}whats-new.html"/>
  <link rel="self" href="${xml(base)}feed.xml"/>
  <updated>${xml(index.changes[0]?.date ?? index.generatedAt)}</updated>
${entries.join('\n')}
</feed>
`;
}
