# Changelog: sdd-engineering

All notable changes to this plugin. Versions follow [semver](https://semver.org/); see [docs/RELEASES.md](../../docs/RELEASES.md) for the bump rules. Report formats and config keys are part of the public interface: changing them is a major bump.

## [1.0.0] - 2026-12-24

### Added

- Agents `spec-creator`, `implementation-planner`, `implementer` and `plan-verifier`, ported from `dev-digest-ai` and made project-neutral.
- Skills `run-plan` (was `execute-plan`) and `workflow-retro` (collector script, price table, rubric, template).
- Plugin-level guard hooks (`implementer-guard.sh`, `write-scope-guard.sh`, `readonly-guard.sh`), active only for this plugin's agents, with `guards.test.sh` (112 cases).
- Project config `.claude/sdd-engineering.json` (`specRoots`, `plansDir`, `retrosDir`, `verify`, `protectedPaths`) with defaults, and an example in `templates/`.
- Templates: spec registry, plan, and a neutral `SPEC-00` example. File routing in `docs/skill-routing.md`. spec-creator eval set in `evals/`.
- Dependencies: `engineering-paved-path`, `research-tools` and `architecture-review`, all `^1.0.0`.

### Changed (compared with the source repo)

- Skills are called by namespace (`engineering-paved-path:<skill>`), and supporting files are found through `${CLAUDE_SKILL_DIR}` and `${CLAUDE_PLUGIN_ROOT}`, not `.claude/skills/`.
- DevDigest paths, packages, commands and rule IDs replaced by config values, inputs and the project's `CLAUDE.md`.
- `implementation-planner` gets a read-only Bash guard (it was prompt-only).
- `run-plan` no longer runs `doc-writer` or `test-writer`. New tests are written after the run, and Gate 2 runs with `tests: pending`.

### Not included

- `test-writer`, `doc-writer`, `pr-self-review` and `engineering-insights` from the source repo.
