#!/usr/bin/env node
// Consistency checks that `claude plugin validate` doesn't do. Run from the repo root:
//   node scripts/check-plugins.mjs
// Fails (exit 1) when:
//   - a plugin has no semver `version`, or plugin.json and its marketplace entry disagree;
//   - a plugin's CHANGELOG.md has no "## [<version>]" heading for its current version;
//   - a declared dependency is not in the marketplace, or its version doesn't satisfy the range;
//   - files that must stay identical across plugins (SHARED below) differ.
// No dependencies: needs Node 18+. Supports the range forms this repo uses: ^x.y.z, ~x.y.z, x.y.z, >=x.y.z.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SHARED = [
  ['plugins/architecture-review/hooks/readonly-guard.sh', 'plugins/sdd-engineering/hooks/readonly-guard.sh'],
];

const errors = [];
const fail = (msg) => errors.push(msg);
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const parse = (v) => {
  const m = SEMVER.exec(v);
  return m ? m.slice(1).map(Number) : null;
};
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function satisfies(version, range) {
  const v = parse(version);
  if (!v) return false;
  let m;
  if ((m = /^\^(\d+\.\d+\.\d+)$/.exec(range))) {
    const r = parse(m[1]);
    if (cmp(v, r) < 0) return false;
    if (r[0] > 0) return v[0] === r[0];
    if (r[1] > 0) return v[0] === 0 && v[1] === r[1];
    return v[0] === 0 && v[1] === 0 && v[2] === r[2];
  }
  if ((m = /^~(\d+\.\d+\.\d+)$/.exec(range))) {
    const r = parse(m[1]);
    return cmp(v, r) >= 0 && v[0] === r[0] && v[1] === r[1];
  }
  if ((m = /^>=(\d+\.\d+\.\d+)$/.exec(range))) return cmp(v, parse(m[1])) >= 0;
  if ((m = /^=?(\d+\.\d+\.\d+)$/.exec(range))) return cmp(v, parse(m[1])) === 0;
  return null; // unsupported range form
}

const marketplace = readJson('.claude-plugin/marketplace.json');
const versions = new Map();
const manifests = new Map();

for (const entry of marketplace.plugins) {
  const dir = entry.source;
  if (typeof dir !== 'string' || !dir.startsWith('./')) continue; // only relative-path plugins live here
  const manifestPath = path.join(dir, '.claude-plugin', 'plugin.json');
  let manifest;
  try {
    manifest = readJson(manifestPath);
  } catch (e) {
    fail(`${entry.name}: cannot read ${manifestPath}: ${e.message}`);
    continue;
  }
  manifests.set(entry.name, { manifest, dir });

  if (manifest.name !== entry.name) fail(`${entry.name}: plugin.json name is "${manifest.name}"`);
  if (!manifest.version || !parse(manifest.version)) {
    fail(`${entry.name}: plugin.json needs a semver "version" (got ${JSON.stringify(manifest.version)})`);
    continue;
  }
  if (entry.version !== manifest.version) {
    fail(`${entry.name}: marketplace.json version ${JSON.stringify(entry.version)} != plugin.json ${manifest.version}`);
  }
  if (entry.description !== manifest.description) {
    fail(`${entry.name}: marketplace.json and plugin.json descriptions differ`);
  }
  versions.set(entry.name, manifest.version);

  const changelog = path.join(ROOT, dir, 'CHANGELOG.md');
  if (!fs.existsSync(changelog)) {
    fail(`${entry.name}: missing CHANGELOG.md`);
  } else {
    const escaped = manifest.version.replace(/\./g, '\\.');
    if (!new RegExp(`^## \\[${escaped}\\]`, 'm').test(fs.readFileSync(changelog, 'utf8'))) {
      fail(`${entry.name}: CHANGELOG.md has no "## [${manifest.version}]" heading`);
    }
  }
  if (!fs.existsSync(path.join(ROOT, dir, 'README.md'))) fail(`${entry.name}: missing README.md`);
}

for (const [name, { manifest }] of manifests) {
  for (const dep of manifest.dependencies ?? []) {
    const depName = typeof dep === 'string' ? dep.split('@')[0] : dep.name;
    const range = typeof dep === 'string' ? null : dep.version;
    if (typeof dep !== 'string' && dep.marketplace && dep.marketplace !== marketplace.name) continue;
    if (!versions.has(depName)) {
      fail(`${name}: depends on "${depName}", which is not in this marketplace`);
      continue;
    }
    if (range) {
      const ok = satisfies(versions.get(depName), range);
      if (ok === null) fail(`${name}: unsupported range "${range}" for ${depName} (use ^, ~, >= or an exact version)`);
      else if (!ok) fail(`${name}: needs ${depName} ${range}, but the marketplace has ${versions.get(depName)}. Raise the range in the same PR as a major bump`);
    }
  }
}

for (const [a, b] of SHARED) {
  const pa = path.join(ROOT, a);
  const pb = path.join(ROOT, b);
  if (!fs.existsSync(pa) || !fs.existsSync(pb)) {
    fail(`shared file missing: ${fs.existsSync(pa) ? b : a}`);
  } else if (!fs.readFileSync(pa).equals(fs.readFileSync(pb))) {
    fail(`${a} and ${b} must be identical; copy your change to both`);
  }
}

if (errors.length) {
  console.error(`check-plugins: ${errors.length} problem(s)`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`check-plugins: ${versions.size} plugins OK (${[...versions].map(([n, v]) => `${n}@${v}`).join(', ')})`);
