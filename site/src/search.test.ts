import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSearch, queryTerms } from './search.ts';
import type { Item } from './lib.ts';

const item = (type: Item['type'], name: string, description: string, plugin = 'git-workflow'): Item => ({
  id: `${type}:${plugin}:${name}`, type, name, plugin, category: 'development', description, body: '', source: '', path: '', updated: null, sha: null, author: null, readme: true, flag: null,
});

const items = [
  item('plugin', 'git-workflow', 'Skills for everyday Git and pull request work'),
  item('skill', 'pr-description', 'Writes pull request description. Use when create a PR, writing a PR or when a User asks to summarize changes for a pull request'),
  item('agent', 'test-writer', 'Writes tests for untested branches in a module', 'test-tools'),
  item('mcp', 'postgres-readonly', 'Inspects schemas and runs SELECT queries', 'db-tools'),
];
const search = createSearch(items);

test('drops filler words', () => {
  assert.deepEqual(queryTerms('I need a skill for PR descriptions'), ['pr', 'descript']);
});

test('natural-language query ranks pr-description first', () => {
  assert.equal(search('I need a skill for PR descriptions')[0]?.name, 'pr-description');
});

test('prefix and typo tolerance', () => {
  assert.equal(search('postg')[0]?.name, 'postgres-readonly');
  assert.equal(search('postgers')[0]?.name, 'postgres-readonly');
});

test('unrelated query returns nothing', () => {
  assert.deepEqual(search('kubernetes cost report'), []);
});
