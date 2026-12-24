import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveRepoLink } from './links.ts';

const from = 'plugins/sdd-engineering/README.md';

test('resolves links relative to the file they are written in', () => {
  // A sibling file, a parent-folder hop and a folder with a trailing slash all become repo paths.
  assert.deepEqual(resolveRepoLink('hooks/hooks.json', from), { path: 'plugins/sdd-engineering/hooks/hooks.json', hash: '' });
  assert.deepEqual(resolveRepoLink('../research-tools/README.md#usage', from), { path: 'plugins/research-tools/README.md', hash: '#usage' });
  assert.deepEqual(resolveRepoLink('./templates/', from), { path: 'plugins/sdd-engineering/templates', hash: '' });
});

test('leaves absolute, anchor and root-relative links alone', () => {
  // These already work on the site, so they are not rewritten.
  for (const href of ['https://example.com', 'mailto:a@b.c', '#install', '/docs/x.md', '']) assert.equal(resolveRepoLink(href, from), null);
});
