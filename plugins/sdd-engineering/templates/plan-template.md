<!--
Development Plan template, as produced by sdd-engineering:implementation-planner (§8 of its prompt).
The planner can't write files: the main thread saves its plan verbatim to the "Plan file" path,
<plansDir>/PLAN-NN-<slug>.md (default docs/plans). Use this file to check a saved plan's shape, or to
write a small plan by hand. Keep every section; write "None" where one doesn't apply.
-->

# Development Plan: <title>
**Goal:** <one sentence> · **Packages:** <api, web, …> · **Spec:** <path provided by caller | none> · **Plan file:** <plansDir>/PLAN-NN-<slug>.md · **Execution mode:** multi-agent | single-agent · **Status:** READY

## Requirements review
- Requirements: <ID: one line each> (AC-n / NFR-n from the provided document, otherwise R-n)
- Clarified: <question → answer>, … (or "None")
- Assumptions: <assumption and why it is safe> (or "None")

## Recommendations
| # | Recommendation | Why | Status |
|---|----------------|-----|--------|
| REC1 | … | <evidence: path:line / constraint> | Applied / Proposed |
(or "None")

## Scope
- In scope: …
- Out of scope (implementation must not touch): …

## Context consulted
- <path>: <why> (notes entries cited by title)

## Constraints (must hold)
| # | Constraint | Source |
|---|------------|--------|
| C1 | <the rule itself, quoted in 1–2 lines, e.g. "routes call services only; never import a repository"> | packages/api/CLAUDE.md / engineering-paved-path:onion-architecture rules/anti-patterns.md §2 / path:line |

## Reuse
- `path:line`: <existing function/pattern>, used in S<n>

## Waves
| Wave | Steps | Package(s) | Depends on | Parallel with | Files (union) |
|------|-------|------------|------------|---------------|---------------|
| W1 | S1, S2 | api (shared contracts, DB) | — | — | … |
| W2 | S3, S4 | api | W1 | W3 | … |
| W3 | S5 | web | W1 | W2 | … |
(parallel waves must have disjoint file sets; single-agent: one row, W1)

## Steps
### S1: <title>
- Wave: W1 · Package: <pkg> · Depends on: —
- Files: `<path>` (create|modify, `:L10-L80` for large files), …
- Change: <precise description; signatures/shapes, not full code>
- Satisfies: <AC-n / NFR-n / R-n>
- Skills (load only if needed): <engineering-paved-path:skill §section>, … (or "none: Constraints C1, C3 cover it")
- Existing tests to keep green: <test paths> (or "none")
- New tests: <path>: <cases, by requirement ID / spec Verify hint> (or "none")
- Verify: `<narrow command | tail>` · `<narrow command | tail>`
- Done when: <observable criterion; mark parts that need new tests "(new tests)">

### S2: …

## Requirements coverage
| Requirement | Step(s) | Test (owner) |
|-------------|---------|--------------|
| AC-1 / R-1 | S2, S4 | packages/api/test/… (unit, new test) |

## Final verification
- <pkg>: `<typecheck | tail>` · `<full unit suite | tail>` · `<integration, if DB code changed | tail>` (run once, by plan-verifier's final pass)

## Execution handoff
- multi-agent: main thread runs `/sdd-engineering:run-plan <Plan file>`: one `implementer` per wave (plan path + wave ID), Gate 1 (`architecture-reviewer` with *Notes for reviewers* ∥ `plan-verifier` mode completeness), fix rounds, Gate 2 (`plan-verifier` mode final, `tests: pending`), optional `/security-review`, `workflow-retro`. Afterwards the *New tests* lines are written, then `plan-verifier` mode final runs again without `tests: pending`.
- single-agent: main thread executes S1…Sn in order itself, loading skills only where *Constraints* don't settle a decision, writes the *New tests* too, runs each step's Verify and the Final verification, and reports per step. No subagents.
(keep only the line for the chosen mode)

## Risks / open questions
- … (or "None")

## Escalate if
- <condition where the implementation must stop and report>

## Notes for reviewers
- <architecture/security hot spots for the separate reviewer agents> (or "None")
- security-review: yes | no (yes when a hot spot concerns input handling, SQL, secrets or prompts)
