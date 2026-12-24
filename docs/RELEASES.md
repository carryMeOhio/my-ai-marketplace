# Releases

## How releases work

Plugins have no `version`, so **every merge to `main` is a release**. Users with auto-update get it on their next Claude Code start; others get it when they update by hand:

```bash
claude plugin marketplace update carrymeohio
claude plugin update <plugin>@carrymeohio
```

Then `/reload-plugins` or a new session.

Because of this, only merge changes that are ready for everyone. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Release tags

Tags mark known-good points on `main` to roll back to. They don't change what users get.

After merging a change and trying it from the marketplace (not just `--plugin-dir`), tag the commit:

```bash
git switch main && git pull
git tag -a release-YYYY-MM-DD -m "<one-line summary>"
git push origin release-YYYY-MM-DD
```

For a second tag on the same day, add `.2`, `.3`: `release-2026-12-24.2`.

Then move the **Unreleased** entries below under a heading for the new tag.

## Changelog

Newest first. Add an entry under **Unreleased** in the same pull request as the change.

### Unreleased

- Repository is now public; README install steps no longer need collaborator access.
- Catalog site in `site/`, deployed to https://carrymeohio.github.io/my-ai-marketplace/ after every merge.
- Docs: contributing rules, plugin guidelines, release and security docs; `scripts/rollback.sh`.

### 9c4d836 (untagged)

- Marketplace `carrymeohio` set up with the `git-workflow` plugin and its `pr-description` skill.

## Rollback

Roll back as soon as a change breaks users: the fix can follow later. Rollbacks go through a pull request like any change.

**Never force-push or rewrite `main`.** Users' copies of the marketplace track it, and rewritten history leaves them unable to update.

### With the script

Requires `gh` (logged in) and `claude`, and a clean working tree.

```bash
# See what would change, without touching anything
scripts/rollback.sh --dry-run <target>

# Do it
scripts/rollback.sh <target>
```

`<target>` is either:

- **A commit**: reverts that one commit (for a squash-merged PR, its commit on `main`).
- **A release tag**: restores `.claude-plugin/` and `plugins/` to that tag in one commit. Docs and scripts are left as they are.

The script makes a `rollback/...` branch from `origin/main`, applies the rollback, runs `claude plugin validate`, pushes and opens a pull request. If a revert conflicts, it stops and prints how to continue or abort.

Then:

1. Review the pull request. Check the `marketplace.json` diff: a rollback must not delete `renames` entries. Restore them if it does.
2. Wait for CI, get a review and squash merge. If users are broken right now, one reviewer reading the diff is enough.
3. Tell users to update (commands above).
4. Add a changelog entry saying what was rolled back and why.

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

claude plugin validate .
git push -u origin rollback/<topic>
gh pr create --base main
```
