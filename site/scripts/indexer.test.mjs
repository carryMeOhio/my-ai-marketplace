import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { buildFeed, buildIndex, splitFrontmatter } from './indexer.mjs';

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'site-index-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof text === 'string' ? text : JSON.stringify(text));
  }
  return root;
}

const marketplace = {
  name: 'demo',
  plugins: [
    { name: 'tools', source: './plugins/tools', description: 'Assorted tools', category: 'development' },
    { name: 'remote', source: { source: 'github', repo: 'x/y' }, description: 'Not in this repo' },
  ],
};
const now = new Date('2026-12-24T00:00:00Z');
const history = (path) =>
  path.endsWith('SKILL.md')
    ? [
        { sha: 'b'.repeat(40), date: '2026-12-20T10:00:00Z', author: 'A', subject: 'fix: tweak skill' },
        { sha: 'a'.repeat(40), date: '2026-10-01T10:00:00Z', author: 'A', subject: 'feat: add skill' },
      ]
    : [{ sha: 'a'.repeat(40), date: '2026-10-01T10:00:00Z', author: 'A', subject: 'feat: add plugin' }];

test('indexes every artifact type from a local plugin', () => {
  const root = fixture({
    '.claude-plugin/marketplace.json': marketplace,
    'plugins/tools/README.md': '---\ntitle: x\n---\n# tools\n',
    'plugins/tools/skills/pr-description/README.md': '# PR skill notes',
    'plugins/tools/skills/pr-description/SKILL.md': '---\nname: pr-description\ndescription: Writes PR descriptions\n---\n\n# Body',
    'plugins/tools/commands/cleanup.md': '---\ndescription: Deletes merged branches\n---\nDo it.',
    'plugins/tools/agents/reviewer.md': '---\nname: reviewer\ndescription: Reviews code\n---\n',
    'plugins/tools/hooks/hooks.json': { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'check.sh' }] }] } },
    'plugins/tools/.mcp.json': { mcpServers: { pg: { command: 'pg-mcp', args: ['--ro'] } } },
  });
  const { index, errors } = buildIndex(root, { history, slug: 'Owner/repo', now });
  assert.deepEqual(errors, []);
  assert.deepEqual(index.items.map((i) => i.id).sort(), [
    'agent:tools:reviewer',
    'command:tools:/cleanup',
    'hook:tools:PreToolUse · Bash',
    'mcp:tools:pg',
    'plugin:tools:tools',
    'skill:tools:pr-description',
  ]);
  const skill = index.items.find((i) => i.type === 'skill');
  assert.equal(skill.flag, 'Updated');
  assert.equal(skill.body, '# Body');
  assert.equal(skill.readme, true);
  assert.deepEqual(skill.readmeDoc, { path: 'plugins/tools/skills/pr-description/README.md', text: '# PR skill notes' });
  assert.deepEqual(index.items.find((i) => i.type === 'plugin').readmeDoc, { path: 'plugins/tools/README.md', text: '# tools' });
  assert.equal(index.items.find((i) => i.type === 'agent').readmeDoc, null);
  assert.equal(index.items.find((i) => i.type === 'plugin').flag, null);
  assert.equal(index.repo.pagesUrl, 'https://owner.github.io/repo/');
  assert.equal(index.changes[0].summary, 'fix: tweak skill');
  assert.equal(index.changes[0].kind, 'Updated');
  assert.ok(index.plugins.tools.files.includes('skills/pr-description/SKILL.md'));
  assert.match(buildFeed(index), /<title>Updated: pr-description \(tools\)<\/title>/);
});

test('reports malformed frontmatter and missing descriptions', () => {
  const root = fixture({
    '.claude-plugin/marketplace.json': marketplace,
    'plugins/tools/skills/bad/SKILL.md': '---\nname: [unclosed\n---\n',
    'plugins/tools/skills/empty/SKILL.md': '---\nname: empty\n---\n',
  });
  const { errors } = buildIndex(root, { history: () => [], slug: 'o/r', now });
  assert.equal(errors.length, 2);
  assert.match(errors[0], /bad\/SKILL\.md: malformed frontmatter/);
  assert.match(errors[1], /empty\/SKILL\.md: frontmatter has no description/);
});

test('splitFrontmatter leaves files without frontmatter alone', () => {
  assert.deepEqual(splitFrontmatter('# Hi'), { data: {}, body: '# Hi' });
});
