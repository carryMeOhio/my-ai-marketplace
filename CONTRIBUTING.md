# Contributing

Every change to `main` reaches users: plugins have no `version`, so the latest commit is the release. These rules keep `main` safe to install from.

## Rules

1. **Never push to `main` directly.** GitHub can't enforce this on our plan, so it's on each of us.
2. **Work on a branch** from an up-to-date `main`, named by type: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`.
3. **Open a pull request.** Title it in the same style as commits (below). Describe what changed and why; `/git-workflow:pr-description` can write it for you.
4. **CI must pass.** The [Validate](.github/workflows/validate.yml) workflow runs `claude plugin validate` on the marketplace and on each plugin.
5. **Get one approving review** from someone other than the author.
6. **Squash merge**, so each pull request is one commit on `main` and easy to revert. Delete the branch afterwards.

## Commit and PR titles

Use `<type>(<scope>): <summary>`, in the imperative and under 72 characters. The scope is the plugin name, if there is one.

```
feat(git-workflow): add commit-message skill
fix(git-workflow): stop pr-description from adding emojis
docs: explain rollback procedure
revert: roll back plugins to release-2026-12-24
```

Types: `feat`, `fix`, `docs`, `chore`, `ci`, `revert`.

## Before you open a pull request

Run from the repository root:

```bash
claude plugin validate .
claude plugin validate ./plugins/<name>
claude --plugin-dir ./plugins/<name>   # try it in a real session
```

The validator warns that `version` is missing. That is expected.

## Checklist

- [ ] Plugin layout and naming follow [PLUGIN-GUIDELINES.md](docs/PLUGIN-GUIDELINES.md).
- [ ] New plugin: entry in [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json), its own `README.md`, and a row in the [README](README.md) table.
- [ ] No `version` in `plugin.json` or `marketplace.json`.
- [ ] Renamed or removed plugin: `renames` entry added, no old entries deleted.
- [ ] No secrets, tokens or internal URLs; see [SECURITY.md](docs/SECURITY.md).
- [ ] No Git LFS files.
- [ ] User-visible change: entry under **Unreleased** in [RELEASES.md](docs/RELEASES.md).

## Something broke after a merge

Don't fix forward under pressure, and never force-push `main`. Roll back with a revert pull request, as described in [RELEASES.md](docs/RELEASES.md#rollback).

## More

- [Plugin guidelines](docs/PLUGIN-GUIDELINES.md)
- [Releases and rollback](docs/RELEASES.md)
- [Security](docs/SECURITY.md)
