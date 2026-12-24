#!/usr/bin/env node
// Bump a plugin's version in plugin.json and its marketplace.json entry, and add a CHANGELOG heading.
//
//   node scripts/bump-version.mjs <plugin> <patch|minor|major|x.y.z> [--from x.y.z] [--note "text"] [--section Changed]
//
//   --from     the version to bump from (default: the plugin's current plugin.json version).
//              scripts/rollback.sh passes origin/main's version, so a rollback always moves forward.
//   --note     a bullet for the new CHANGELOG section (default: "TODO: describe the change").
//   --section  the Keep a Changelog section for the note (default: Changed).
//
// Run from the repo root. No dependencies: needs Node 18+.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const from = opt('from');
const note = opt('note') ?? 'TODO: describe the change';
const section = opt('section') ?? 'Changed';
const [plugin, kind] = args;

const die = (msg) => {
  console.error(`bump-version: ${msg}`);
  process.exit(1);
};
if (!plugin || !kind) die('usage: bump-version.mjs <plugin> <patch|minor|major|x.y.z> [--from x.y.z] [--note text] [--section Changed]');

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const marketplacePath = '.claude-plugin/marketplace.json';
const marketplace = JSON.parse(fs.readFileSync(marketplacePath, 'utf8'));
const entry = marketplace.plugins.find((p) => p.name === plugin);
if (!entry) die(`no plugin "${plugin}" in ${marketplacePath}`);
const dir = entry.source;
const manifestPath = path.join(dir, '.claude-plugin', 'plugin.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const previous = manifest.version;
const base = from ?? previous;
const m = SEMVER.exec(base ?? '');
if (!m) die(`base version ${JSON.stringify(base)} is not x.y.z`);
let [maj, min, pat] = m.slice(1).map(Number);
let next;
if (kind === 'major') next = `${maj + 1}.0.0`;
else if (kind === 'minor') next = `${maj}.${min + 1}.0`;
else if (kind === 'patch') next = `${maj}.${min}.${pat + 1}`;
else if (SEMVER.test(kind)) next = kind;
else die(`unknown bump "${kind}"`);

// Keep key order: replace the value in place, or insert "version" after "name".
const setVersion = (obj) => {
  if ('version' in obj) {
    obj.version = next;
    return obj;
  }
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = v;
    if (k === 'name') out.version = next;
  }
  return out;
};
fs.writeFileSync(manifestPath, JSON.stringify(setVersion(manifest), null, 2) + '\n');
marketplace.plugins = marketplace.plugins.map((p) => (p.name === plugin ? setVersion(p) : p));
fs.writeFileSync(marketplacePath, JSON.stringify(marketplace, null, 2) + '\n');

const changelogPath = path.join(dir, 'CHANGELOG.md');
const date = new Date().toISOString().slice(0, 10);
const heading = `## [${next}] - ${date}\n\n### ${section}\n\n- ${note}\n\n`;
let changelog = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, 'utf8') : `# Changelog: ${plugin}\n\n`;
const i = changelog.search(/^## /m);
changelog = i === -1 ? changelog.replace(/\n*$/, '\n\n') + heading : changelog.slice(0, i) + heading + changelog.slice(i);
fs.writeFileSync(changelogPath, changelog);

console.log(`${plugin}: ${previous ?? 'none'} -> ${next} (${manifestPath}, ${marketplacePath}, ${changelogPath})`);
