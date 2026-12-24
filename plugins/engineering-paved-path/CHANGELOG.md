# Changelog: engineering-paved-path

All notable changes to this plugin. Versions follow [semver](https://semver.org/); see [docs/RELEASES.md](../../docs/RELEASES.md) for the bump rules.

## [1.0.0] - 2026-12-24

### Added

- Skills `react-best-practices`, `react-architecture`, `react-testing-library`, `fastify-best-practices`, `onion-architecture`, `unit-testing`, `security`, `typescript-expert`, `zod` and `mermaid-diagram`, ported from `dev-digest-ai`.
- `unit-testing` evals (3 cases in `claude plugin eval` format).
- `THIRD_PARTY_LICENSES.md` with the upstream licences.

### Changed (compared with the source repo)

- `onion-architecture`, `unit-testing` and `react-architecture` §12 rewritten around a generic layout instead of one project's paths.
- `tile.json` registry files, the Python eval grader and the project-bound `pr-summary-mock-llm` eval case removed.

### Not included

- `next-best-practices`: its upstream repo (`vercel-labs/next-skills`) publishes no licence, so it can't be redistributed.
