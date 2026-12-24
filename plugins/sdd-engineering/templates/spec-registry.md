# Specs

Behavioural specifications for Spec-Driven Development. A spec says **what** the system shall do and **why**. It never says **how** it is built. Specs are written by the `sdd-engineering:spec-creator` agent and approved by a human. They are the oracle for `implementation-planner` (steps cite `AC-n`; it reads specs but never writes or judges them), for whoever writes the tests (expected behaviour), and for `plan-verifier` (one matrix row per `AC-n` and `NFR-n`).

> Created from the `sdd-engineering` plugin template. Quality bar: `SPEC-00-example.md` in the plugin's `templates/` folder, or a project `SPEC-00` in this folder if you add one.

## Where specs live

Spec roots are listed in `specRoots` in `.claude/sdd-engineering.json` (default: `docs/specs`, this folder).

| Feature touches | Folder |
|-----------------|--------|
| one package with its own spec root | that package's root |
| two or more packages | the first spec root (this folder) |

File name: `SPEC-NN-<kebab-slug>.md`. The plugin's guard hook locks each `spec-creator` session to **one** spec root, at its first write. This file (the registry) is the only exception, and is always writable.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> draft: spec-creator writes
    draft --> draft: answer Q-n, re-run spec-creator
    draft --> approved: human sets Status (no open Q-n)
    approved --> implemented: human, after plan-verifier final VERIFIED with tests written
    approved --> superseded: newer spec sets Supersedes
    implemented --> superseded: newer spec sets Supersedes
```

- `draft`: written by `spec-creator`. It may have open `[NEEDS CLARIFICATION]` items.
- `approved`: set **only by a human**, and only once `[NEEDS CLARIFICATION]` is `None`. `implementation-planner` does not check or judge spec status, so hand it only `approved` specs.
- `implemented`: set by a human after `plan-verifier` returns `VERIFIED` in `final` mode **without** `tests: pending`. Add "Verified by" test links per AC at the same time.
- `superseded by SPEC-NN`: an accepted decision is never rewritten. A newer spec supersedes it.

## Writing rules (summary)

- Acceptance criteria use **EARS**, one pattern per AC: `[Ubiquitous]` the X shall… · `[Event]` WHEN… · `[State]` WHILE… · `[Unwanted]` IF… THEN… · `[Optional]` WHERE…
- Every AC and NFR has a `Verify:` hint giving the test level (`unit` / `it` / `e2e`) and what to assert.
- Each input carries one provenance tag: `[reused: SPEC-NN]`, `[deterministic: <source>]`, `[llm: <prompt or agent>]` or `[user: <source>]`. Foreign and LLM text is listed under *Untrusted inputs*.
- A *Traceability* table links US → AC/NFR → EC → Verify → design.
- IDs (`US-n`, `AC-n`, `NFR-n`, `EC-n`, `D-n`, `Q-n`) are never renumbered. A removed item stays, struck through, with a reason.

## Registry

Next free ID = highest `SPEC-NN` below + 1. `SPEC-00` is reserved for the example.

| ID | Title | Module | Status | Path | Supersedes |
|----|-------|--------|--------|------|------------|
