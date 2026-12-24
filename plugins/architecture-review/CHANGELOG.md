# Changelog: architecture-review

All notable changes to this plugin. Versions follow [semver](https://semver.org/); see [docs/RELEASES.md](../../docs/RELEASES.md) for the bump rules.

## [1.0.0] - 2026-12-24

### Added

- Agent `architecture-reviewer`, ported from `dev-digest-ai` and generalized:
  - a generic rule catalogue (Backend B1–B13, Contracts C1–C3, Frontend F1–F8, Tests T1), sourced from the `engineering-paved-path` skills;
  - project rules (`P1…Pn`) read from caller input, `docs/architecture-rules.md` or `CLAUDE.md`;
  - the DevDigest-specific S/K/R/W rule IDs are gone.
- Plugin-level `PreToolUse` hook `readonly-guard.sh inspect`, active only for this agent, with `guards.test.sh`.
- Dependency on `engineering-paved-path` `^1.0.0`.
- The reviewer loads `fastify-best-practices` and `zod` whenever `CLAUDE.md`, a `package.json` or the changed imports mention them (found in a live test, where it skipped them).
