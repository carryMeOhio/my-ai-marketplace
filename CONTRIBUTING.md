# Contributing

Plugins are versioned: a change reaches users when a pull request that bumps the plugin's `version` is merged to `main`. Anything merged is installable from `main`, so these rules keep it safe to install from.

## Rules

1. **Never push to `main` directly.** GitHub can't enforce this on our plan, so it's on each of us.
2. **Work on a branch** from an up-to-date `main`, named by type: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`.
3. **Open a pull request.** Title it in the same style as commits (below). Describe what changed and why; `/git-workflow:pr-description` can write it for you.
4. **CI must pass.** The [Validate](.github/workflows/validate.yml) workflow runs `claude plugin validate --strict` on the marketplace and on each plugin, [`scripts/check-plugins.mjs`](scripts/check-plugins.mjs) (versions, changelogs, dependency ranges, shared files), and every `hooks/guards.test.sh`. After a merge to `main` it also tags each new plugin version (`<plugin>--v<x.y.z>`).
5. **Get one approving review** from someone other than the author.
6. **Squash merge**, so each pull request is one commit on `main` and easy to revert. Delete the branch afterwards.

## Commit and PR titles

Use `<type>(<scope>): <summary>`, in the imperative and under 72 characters. The scope is the plugin name, if there is one.

```
feat(git-workflow): add commit-message skill
fix(git-workflow): stop pr-description from adding emojis
feat(sdd-engineering)!: rename plan-verifier report sections
docs: explain rollback procedure
revert: roll back plugins to release-2026-12-24
```

Types: `feat`, `fix`, `docs`, `chore`, `ci`, `revert`. Add `!` after the scope for a change that needs a major version bump.

## Before you open a pull request

Run from the repository root:

```bash
node scripts/bump-version.mjs <name> <patch|minor|major> --note "<what changed>"
claude plugin validate --strict .
claude plugin validate --strict ./plugins/<name>
node scripts/check-plugins.mjs
bash plugins/<name>/hooks/guards.test.sh   # if the plugin has hooks
claude --plugin-dir ./plugins/<name>       # try it in a real session; add --plugin-dir for each dependency
```

The validator may warn about a missing icon or licence. Those are requirements of Anthropic's public plugin directory, not of this marketplace.

## Checklist

- [ ] Plugin layout and naming follow [PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md).
- [ ] New plugin: entry in [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json), its own `README.md` and `CHANGELOG.md`, a row in the [README](README.md) table and in the versions table in [RELEASES.md](docs/RELEASES.md#current-versions).
- [ ] Changed plugin: `version` bumped in `plugin.json` and `marketplace.json` (same value), with a `CHANGELOG.md` section. See [which part to bump](docs/RELEASES.md#versions).
- [ ] Major bump of a plugin others depend on: their ranges raised in the same pull request.
- [ ] No project-specific paths, names or rules in skills or agents.
- [ ] Renamed or removed plugin: `renames` entry added, no old entries deleted.
- [ ] No secrets, tokens or internal URLs; see [SECURITY.md](docs/SECURITY.md).
- [ ] No Git LFS files.
- [ ] Marketplace-level change (new plugin, process, catalogue): entry under **Unreleased** in [RELEASES.md](docs/RELEASES.md#changelog).

## Something broke after a merge

Don't fix forward under pressure, and never force-push `main`. Roll back with a revert pull request, as described in [RELEASES.md](docs/RELEASES.md#rollback).

## More

- [Plugin guidelines](docs/PLUGIN-GUIDELINES.md)
- [Releases and rollback](docs/RELEASES.md)
- [Security](docs/SECURITY.md)
