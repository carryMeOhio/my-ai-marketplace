# Releases

## How releases work

Every plugin has a semver `version` in its `plugin.json` and in its `marketplace.json` entry. **Users get a change only when that version changes.** A merge to `main` that changes a plugin without bumping its version reaches nobody.

So a release is: a pull request that changes a plugin, bumps its `version`, and adds a `CHANGELOG.md` section, merged to `main`. Users with auto-update get it on their next Claude Code start. Others get it when they update by hand:

```bash
claude plugin marketplace update carrymeohio
claude plugin update <plugin>@carrymeohio
```

Then `/reload-plugins` or a new session.

Only merge changes that are ready for everyone. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Current versions

| Plugin | Version | Depends on | Changelog |
|--------|---------|------------|-----------|
| `git-workflow` | 1.0.1 | none | [CHANGELOG](../plugins/git-workflow/CHANGELOG.md) |
| `engineering-paved-path` | 1.0.0 | none | [CHANGELOG](../plugins/engineering-paved-path/CHANGELOG.md) |
| `research-tools` | 1.0.0 | none | [CHANGELOG](../plugins/research-tools/CHANGELOG.md) |
| `architecture-review` | 1.0.0 | `engineering-paved-path` ^1.0.0 | [CHANGELOG](../plugins/architecture-review/CHANGELOG.md) |
| `sdd-engineering` | 1.0.0 | `engineering-paved-path` ^1.0.0, `research-tools` ^1.0.0, `architecture-review` ^1.0.0 | [CHANGELOG](../plugins/sdd-engineering/CHANGELOG.md) |

Update this table in the same pull request as a version bump.

## Versions

Bump one part per pull request, by the largest change in it:

| Bump | When | Examples |
|------|------|----------|
| **patch** `1.0.0 → 1.0.1` | Wording, fixes, behaviour that matches what the docs already promise | Clearer skill text, a guard bug fix, a typo in a report template |
| **minor** `1.0.0 → 1.1.0` | Something new that existing users and dependents don't have to adapt to | A new skill or agent, a new optional config key, a new report section that consumers can ignore |
| **major** `1.0.0 → 2.0.0` | Anything that can break users or dependent plugins | A removed or renamed skill or agent, a changed report format, a renamed config key, a guard that now blocks something it allowed |

Bump with the script, which updates `plugin.json`, the marketplace entry and `CHANGELOG.md` together:

```bash
node scripts/bump-version.mjs <plugin> <patch|minor|major> --section Added --note "Add the commit-message skill"
```

Then edit the new `CHANGELOG.md` section if it needs more than one line.

### Dependencies and major bumps

`sdd-engineering` and `architecture-review` declare `^1.0.0` ranges on the plugins they use. A caret range accepts any minor or patch release of the same major. When a dependency goes to a new major:

1. Bump the dependency's major.
2. In the same pull request, check every dependent still works with it. Raise its range (`^2.0.0`) and bump the dependent too (at least a patch).

If the range isn't satisfied, Claude Code disables the dependent plugin when it loads. CI ([`check-plugins.mjs`](../scripts/check-plugins.mjs)) fails before that can merge.

## Release tags

Two kinds of tags, for two purposes:

- **Plugin tags** `<plugin>--v<x.y.z>` (e.g. `sdd-engineering--v1.0.0`) mark each plugin version. This is the format Claude Code uses to resolve dependency ranges for git-hosted plugins, so keeping it means the plugins can later move to their own repos without retagging. The `tag` job in the [Validate](../.github/workflows/validate.yml) workflow creates them automatically after a bump is merged to `main`, once validation passes. If that job fails, tag by hand:

  ```bash
  git switch main && git pull
  claude plugin tag --push plugins/<plugin>      # once per bumped plugin; --dry-run to preview
  ```

  It checks that `plugin.json` and the marketplace entry agree before tagging.

- **Catalogue tags** `release-YYYY-MM-DD` mark a known-good state of the whole marketplace: every plugin at a set of versions that work together. A commit or tag pins the catalogue. These are the targets for rollback. After merging and trying a change from the marketplace (not just `--plugin-dir`), tag the commit:

  ```bash
  git tag -a release-YYYY-MM-DD -m "<one-line summary>"
  git push origin release-YYYY-MM-DD
  ```

  For a second tag on the same day, add `.2`, `.3`: `release-2026-12-24.2`.

Then move the **Unreleased** entries below under a heading for the new catalogue tag.

## Changelog

Each plugin's own history is in its `CHANGELOG.md`. This log records marketplace-level changes: catalogue tags, new plugins, process changes. Newest first. Add an entry under **Unreleased** in the same pull request as the change.

### Unreleased

- Tags: backfilled plugin tags (`*--v1.0.0` on `1e0121e`, `git-workflow--v1.0.1` on `2853426`) and the first catalogue tag `release-2026-12-24`.
- CI: a `tag` job in the Validate workflow creates missing plugin tags after each merge to `main`.

### release-2026-12-24

Tagged on `2853426`. `git-workflow` 1.0.1, all other plugins 1.0.0.

- `git-workflow` 1.0.1: `pr-description` wording fixes. Also the first release used to check that auto-update reaches users.
- New plugins: `engineering-paved-path` 1.0.0, `research-tools` 1.0.0, `architecture-review` 1.0.0, `sdd-engineering` 1.0.0, ported from `dev-digest-ai` and made project-neutral. Spec: [docs/specs/sdd-plugins.md](specs/sdd-plugins.md).
- Versioning: every plugin now has a semver `version` (`git-workflow` starts at 1.0.0), a `CHANGELOG.md`, and dependency ranges where it uses another plugin.
- CI: `claude plugin validate --strict`, [`scripts/check-plugins.mjs`](../scripts/check-plugins.mjs) (versions, changelogs, dependency ranges, shared files) and the guard hook tests.
- Scripts: [`scripts/bump-version.mjs`](../scripts/bump-version.mjs); `scripts/rollback.sh` now releases rolled-back plugins as new patch versions.
- Docs: contributing rules, plugin guidelines, release and security docs; `scripts/rollback.sh`.

### 9c4d836 (untagged)

- Marketplace `carrymeohio` set up with the `git-workflow` plugin and its `pr-description` skill.

## Rollback

Roll back as soon as a change breaks users: the fix can follow later. Rollbacks go through a pull request like any change.

**Never force-push or rewrite `main`.** Users' copies of the marketplace track it, and rewritten history leaves them unable to update.

**A rollback moves versions forward.** Users on the bad version only get the restored content if the version changes again. So a rollback ships the old content as the next patch above the current version: if `main` has 1.2.0 (bad) and you roll back to 1.1.0's content, it ships as **1.2.1**. Never publish an old version number again.

### With the script

Requires `gh` (logged in), `claude` and `node`, and a clean working tree.

```bash
# See what would change, without touching anything
scripts/rollback.sh --dry-run <target>

# Do it
scripts/rollback.sh <target>
```

`<target>` is either:

- **A commit**: reverts that one commit (for a squash-merged PR, its commit on `main`).
- **A release tag**: restores `.claude-plugin/` and `plugins/` to that tag in one commit. Docs and scripts are left as they are.

The script makes a `rollback/...` branch from `origin/main` and applies the rollback. Then, for every plugin it touched, it sets the version to the next patch above `origin/main`'s and adds a *Reverted* section to its `CHANGELOG.md` (keeping the history). It runs `claude plugin validate --strict` and `check-plugins.mjs`, pushes, and opens a pull request. If a revert conflicts, it stops and prints how to continue or abort.

Then:

1. Review the pull request. Check the `marketplace.json` diff: a rollback must not delete `renames` entries. Restore them if it does. Check that dependency ranges still match (CI does too).
2. Wait for CI, get a review and squash merge. If users are broken right now, one reviewer reading the diff is enough.
3. Tell users to update (commands above).
4. Add a changelog entry here saying what was rolled back and why.

### By hand

If the script can't run:

```bash
git fetch origin
git switch -c rollback/<topic> origin/main

# One commit (add -m 1 if it is a merge commit)
git revert <commit>

# Or back to a release tag
git restore --source=<tag> --staged --worktree -- .claude-plugin plugins
git commit -m "revert: roll back plugins to <tag>"

# Release each touched plugin as the next patch above main's version
git restore --source=origin/main -- plugins/<plugin>/CHANGELOG.md
node scripts/bump-version.mjs <plugin> patch --from <version on origin/main> --section Reverted --note "Rolled back to <target>."
git commit -am "chore: release rolled-back plugins as new patch versions"

claude plugin validate --strict .
node scripts/check-plugins.mjs
git push -u origin rollback/<topic>
gh pr create --base main
```
