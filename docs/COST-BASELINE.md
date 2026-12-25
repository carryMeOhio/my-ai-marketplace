# Cost baseline

What it costs to run a plugin from this marketplace on one task, and which model does the work. Last updated: 2026-12-25.

Only `sdd-engineering` has a cost of its own. It runs several agents per feature on fixed models. The other plugins (`git-workflow`, `engineering-paved-path`, `research-tools`, `architecture-review`) add skills or one agent to your session, so they cost what your normal session usage costs.

## Summary

A **task** is one feature taken through the `sdd-engineering` pipeline: spec → plan → `run-plan` (waves, two gates, fix rounds) → retro.

| Phase | Typical cost | Wall time | Main model |
|-------|--------------|-----------|------------|
| Spec (`spec-creator`, interview) | ≈ $5 | ≈ 25 min | Opus |
| Plan (`implementation-planner`) | not measured yet | — | Opus |
| Build and verify (`/sdd-engineering:run-plan`, 5–8 waves) | ≈ $6–11 | 25–95 min | Sonnet agents + your session model |
| Same, plus test-writing and doc passes | ≈ $12–24 | up to 5 h | as above |
| **One feature, end to end** | **≈ $12–20** | **≈ 1–2 h** | |

- These figures are **estimates** made from session token logs at API list prices. They are not invoices.
- On a Pro or Max subscription you don't pay per token. You spend usage limits instead, and the token counts below show how much.
- The biggest variable is your **main-session model**. The orchestrator thread runs on whatever model you picked. On Opus it was the most expensive part of every run (see [Where the money goes](#where-the-money-goes)).

## Which model runs what

From each agent's `model:` frontmatter and [`run-plan`'s Models section](../plugins/sdd-engineering/skills/run-plan/SKILL.md):

| Component | Plugin | Model | When it runs |
|-----------|--------|-------|--------------|
| `spec-creator` | `sdd-engineering` | Opus | Once per feature |
| `implementation-planner` | `sdd-engineering` | Opus | Once per feature, plus any re-plan |
| `implementer` | `sdd-engineering` | Sonnet | Once per wave, and once per fix round |
| `plan-verifier` | `sdd-engineering` | Sonnet | Gate 1 (completeness), Gate 2 (final), each re-run |
| `architecture-reviewer` | `architecture-review` | Sonnet; `run-plan` overrides to Opus only when the plan touches LLM prompts or safety checks, shared contracts, or DB schema | Gate 1, each re-run |
| `researcher` | `research-tools` | Sonnet | Only when an agent lists open questions |
| `run-plan`, `workflow-retro` (skills) | `sdd-engineering` | Your session model | Orchestration and the retro |
| All other skills (`pr-description`, paved-path skills) | `git-workflow`, `engineering-paved-path` | Your session model | Loaded into the session that uses them |

## Prices used

Costs use [`plugins/sdd-engineering/skills/workflow-retro/prices.json`](../plugins/sdd-engineering/skills/workflow-retro/prices.json), last reviewed 2026-12-06. Per 1M tokens:

| Model | Input | Output | Cache read | Cache write (5 min) |
|-------|-------|--------|------------|---------------------|
| Opus 5.5 | $4.00 | $20.00 | $0.20 | $5.00 |
| Sonnet 5.5 | $2.00 | $10.00 | $0.10 | $2.50 |

`prices.json` is the source of truth. When prices change, update it first and then this page.

## Measured runs

Six runs, from the retros of the project the pipeline was ported from (a TypeScript monorepo: Fastify API + React web). Each row is one `workflow-retro` ledger line.

| Date | Phase | Agents | Wall time | Output tokens | Cache-read tokens | Cache-write tokens | Reported $ | All-Sonnet floor | All-Opus ceiling | Gate 1 / Gate 2 first pass | Fix rounds |
|------|-------|-------:|----------:|--------------:|------------------:|-------------------:|-----------:|-----------------:|-----------------:|----------------------------|-----------:|
| 2026-12-05 | Spec (SPEC-01) | 2 | 0:23 | 80,027 | 4.83M | 0.44M | $5.00 | $2.39 | $4.79 ¹ | — | — |
| 2026-12-06 | run-plan (PLAN-01, 8 waves) | 15 | 0:25 | 183,698 | 13.54M | 1.10M | $7.67 | $5.95 | $11.90 | yes / no | 1 |
| 2026-12-06 | run-plan (PLAN-02, 4 waves) | 12 | 0:38 | 179,210 | 10.41M | 1.01M | $4.80 ² | $5.36 | $10.72 | no / yes | 1 |
| 2026-12-13 | run-plan (PLAN-03, 6 waves) | 12 | 0:57 | 177,653 | 14.68M | 0.94M | $4.93 ² | $5.60 | $11.21 | no / no | 2 |
| 2026-12-19 | run-plan + tests + docs (PLAN-04, 8 waves) | 20 | 5:00 | 331,862 | 35.23M | 2.08M | $12.35 ² | $12.04 | $24.09 | yes / yes | 0 |
| 2026-12-19 | run-plan + tests + docs (PLAN-05, 5 waves) | 16 | 1:33 | 276,820 | 37.28M | 1.54M | $8.46 ² | $10.34 | $20.68 | yes / no | 1 |

¹ Above the ceiling because part of the cache writes used the 1-hour rate (2× input). The bounds price every write at the 5-minute rate.
² **Undercount.** The collector priced only full model ids. Subagents logged under the aliases `opus` or `sonnet` were left out of the total: Opus reviewers in PLAN-02, 03 and 04, and ≈ 17.5M Sonnet subagent tokens in PLAN-05. A reported value below the all-Sonnet floor can only be an undercount.

**How the bounds work.** Each run's ledger token totals are priced as if every token were Sonnet (floor) and then as if every token were Opus (ceiling), with cache writes at the 5-minute rate. The real cost lies between the two. It sits nearer the floor when the main session runs on Sonnet, and nearer the middle when it runs on Opus. The summary ranges above come from these bounds, not from the reported column.

## Where the money goes

From the per-agent scorecards in those retros:

- **Cache reads are 90–95% of all tokens.** Each agent turn re-reads its context from cache. More turns per agent means more cost, even when little output is produced.
- **The orchestrator thread is the largest single cost** when it runs on Opus: $3.50 of $7.67 in PLAN-01, $7.76 of $8.46 in PLAN-05 (peak context 366K tokens). It relays reports and keeps the spec and plan phases in context.
- **One implementer wave costs ≈ $0.15–0.65 on Sonnet** (6–25 turns, 0.3–2M tokens). A fix-round implementer costs ≈ $0.10–0.25.
- **An Opus `architecture-reviewer` run costs ≈ $1.00–1.25**. A re-check costs ≈ $0.30.
- **A `plan-verifier` run costs ≈ $0.30–0.40**. The Gate 2 run grows when it re-runs full suites (PLAN-05: 3.96M tokens).
- **Fix rounds** add one implementer run plus a gate re-run, ≈ $0.5–1.5 each.
- **Tests can cost more than the code.** In PLAN-04, the 6 test-writer runs used 6.42M tokens against 5.75M for the 8 implementer waves.

The controls that keep these down are listed in the `sdd-engineering` README under [Where the tokens go](../plugins/sdd-engineering/README.md#where-the-tokens-go-and-what-keeps-them-down).

### Ways to spend less

- Run the main session on Sonnet for `run-plan`. Keep Opus for the spec and plan sessions, which run as their own agents anyway.
- Start `run-plan` in a fresh session, so the orchestrator doesn't carry the spec and planning context.
- Use single-agent mode for small changes in one package, when the planner recommends it.

## Gaps

- **`implementation-planner` has no measured run yet.** It runs on Opus with `maxTurns: 40`, so expect a cost close to a spec session. Run `/sdd-engineering:workflow-retro` after the next planner session and add the row.
- **Alias pricing.** `collect.mjs` doesn't map the `opus` and `sonnet` aliases to a price, so new retros can still undercount. Until that's fixed, use the floor and ceiling columns.
- **One codebase.** All runs come from one TypeScript monorepo. Larger plans, other stacks or slower test suites will move the numbers.

## Updating this baseline

1. Run `/sdd-engineering:workflow-retro` at the end of a run (`run-plan` does this for you).
2. Add a row to [Measured runs](#measured-runs) from the new `ledger.jsonl` line, with its floor and ceiling.
3. Revise the summary ranges if the new run falls outside them, and update the date at the top.
4. When `prices.json` changes, recompute every floor and ceiling.
