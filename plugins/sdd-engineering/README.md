# sdd-engineering

A **Spec-Driven Development** pipeline for Claude Code. A feature goes from a request (and optional designs) to a verified implementation through four agents and two skills, with a human approval at each decision point:

1. **Spec:** `spec-creator` interviews you and writes a testable spec (EARS acceptance criteria, edge cases, NFRs, Verify hints). You approve it.
2. **Plan:** `implementation-planner` turns the approved spec into a Development Plan, grouped into waves. You approve it.
3. **Build:** `/sdd-engineering:run-plan` runs one `implementer` per wave, two review gates and capped fix rounds.
4. **Verify:** `plan-verifier` checks every plan item and spec criterion against the code, with evidence. `architecture-reviewer` checks the boundaries.
5. **Learn:** `/sdd-engineering:workflow-retro` reports tokens, cost, timing and what to improve.

Each agent starts with a fresh context and gets paths, not pasted text, so reviewers judge the code rather than the implementer's reasoning. Guard hooks enforce what each agent may touch.

## Install

```bash
claude plugin marketplace add carryMeOhio/my-ai-marketplace   # once
claude plugin install sdd-engineering@carrymeohio
```

This also installs its dependencies:

```mermaid
flowchart LR
  sdd[sdd-engineering] -->|^1.0.0| epp[engineering-paved-path]
  sdd -->|^1.0.0| rt[research-tools]
  sdd -->|^1.0.0| ar[architecture-review]
  ar -->|^1.0.0| epp
```

| Dependency | What sdd-engineering uses it for |
|---|---|
| [`engineering-paved-path`](../engineering-paved-path/README.md) | Stack skills the planner quotes into *Constraints* and the implementer loads per step (`onion-architecture`, `react-architecture`, `zod`, …); `security` and `unit-testing` for specs and test hints |
| [`research-tools`](../research-tools/README.md) | `researcher` answers the external or repo questions that the planner and spec-creator list as open |
| [`architecture-review`](../architecture-review/README.md) | `architecture-reviewer` is Gate 1's boundary check |

Requirements: `git`, `jq` (for the guard hooks) and Node.js 18+ (for the retro collector).

## Quick start

```bash
# 1. Spec: live interview as the main thread
claude --agent sdd-engineering:spec-creator
> Add a status filter to the ticket list. Design: ./designs/ticket-filters.png
#    → docs/specs/SPEC-07-ticket-filters.md (Status: draft). Review it and set Status: approved yourself.

# 2. Plan: the planner asks about gaps and the execution mode
claude --agent sdd-engineering:implementation-planner
> Plan docs/specs/SPEC-07-ticket-filters.md
#    → save the plan it returns to docs/plans/PLAN-07-ticket-filters.md

# 3. Build and verify (multi-agent mode), in a fresh session on a feature branch
claude
> /sdd-engineering:run-plan docs/plans/PLAN-07-ticket-filters.md

# 4. Afterwards: write the plan's "New tests", then re-run plan-verifier in final mode
# 5. The retro runs at the end of run-plan; run it by hand after any other multi-agent session
> /sdd-engineering:workflow-retro
```

You can also run the agents as subagents from a normal session ("use sdd-engineering:spec-creator to spec …"). Then they can't ask you questions directly: they return `NEEDS_CLARIFICATION` with questions, options and defaults. Answer them and run the agent again.

## How it fits together

```
request + designs ─► spec-creator (main thread, interview) ─► Spec (draft) ─► you approve
                                                                        │
request (+ approved spec) ─► implementation-planner ─► plan saved to docs/plans/PLAN-NN-<slug>.md ─► you approve
                                                                        │
             single-agent ◄─────────────────────────────────────────────┤
             (main thread implements, tests, verifies)                  │ multi-agent: new session, /sdd-engineering:run-plan <plan>
                                                                        ▼
  Waves      implementer W1 (contracts / DB) ─► implementer W2 ∥ implementer W3  (fresh context per wave;
             parallel only when waves share no file; typecheck + related tests; no new tests)
                                                                        ▼
  Gate 1     architecture-reviewer  ∥  plan-verifier mode=completeness  (read-only, static + typecheck)
                │ CRITICAL / NOT MET ─► implementer mode=fix (fresh, findings only) ─► re-run that gate   ≤2 rounds
                ▼
  Gate 2     plan-verifier mode=final, tests: pending  (the ONLY full-suite run; new-test rows DEFERRED)
                │ NOT MET ─► implementer mode=fix ─► Gate 2 again                                          ≤2 rounds
                ▼
             (optional) /security-review · /code-review
                ▼
             workflow-retro (retro.md: tokens, $, timeline, scorecard, suggestions + ledger.jsonl)

  Afterwards, by hand:  write the plan's "New tests" → implementer mode=fix if they expose bugs
                        → plan-verifier mode=final (no tests: pending) → you set the spec to implemented

  Re-plan with implementation-planner when a fix needs a design change, or after 2 failed rounds.
  researcher (research-tools): external or repo questions, asked only via the main thread.
```

**No agent spawns other agents.** Only the main thread runs agents and relays reports between them, by path. Agents that need outside facts list them as open questions for the main thread to send to `researcher`.

**Single-agent mode:** for small changes in one package, the planner may recommend a single-agent pass. Then the main thread executes the plan itself, writes the new tests too, and runs every Verify command. You can still run `architecture-reviewer` or `plan-verifier` by hand as an independent check.

## Agents and skills

| Component | Call it with | Model | Can write? | Input | Output |
|-------|------|-------|-----------|-------|--------|
| `spec-creator` | `claude --agent sdd-engineering:spec-creator` | Opus | `*.md` in **one** spec root per session, plus the registry (guarded) | A feature request, screenshots or text designs | Spec (`SPEC-NN`) + Spec Report |
| `implementation-planner` | `claude --agent sdd-engineering:implementation-planner` | Opus | No (read-only Bash, guarded) | A request, optionally an approved spec | Development Plan, with waves |
| `implementer` | spawned by `run-plan` | Sonnet | Production code in its wave's files (guarded) | Plan path + `wave: W<n>`, or `mode: fix` + findings | Implementation Report |
| `plan-verifier` | spawned by `run-plan`, or "use sdd-engineering:plan-verifier on <plan>, mode final" | Sonnet | No (re-runs tests and typecheck, guarded) | Plan path + mode + reports | Verification Report (traceability matrix) |
| `run-plan` | `/sdd-engineering:run-plan <plan>` | session model | Reports only | An approved multi-agent plan | Reports in `PLAN-NN/reports/` + summary |
| `workflow-retro` | `/sdd-engineering:workflow-retro [session \| plan] [--since ISO]` | session model | Retro report + ledger line | A plan path, a session id, or nothing | `retro.md` + `ledger.jsonl` line |

**Bugs and security are not covered by an agent.** `architecture-reviewer` checks boundaries only. For correctness, run the built-in `/code-review` on the diff. For security, run `/security-review` (the plan's *Notes for reviewers* says `security-review: yes` when it's needed).

### What each agent guarantees

- **spec-creator** specifies *what* and *why*, never *how*. Every AC uses one EARS pattern (`[Ubiquitous]`, `[Event] WHEN`, `[State] WHILE`, `[Unwanted] IF…THEN`, `[Optional] WHERE`) and carries a `Verify:` hint. It reviews designs for missing states, failure modes, data sources, a11y and up to 5 UX proposals, runs a 13-item self-check against the written file, and **never** sets `Status: approved`.
- **implementation-planner** reviews requirements (or only feasibility, if you give it an approved spec), always asks for the execution mode, quotes the paved-path rules each step depends on under *Constraints*, and splits tests into *Existing tests to keep green* and *New tests*. It does no spec work.
- **implementer** executes one wave, writes no new tests, runs only narrow checks (typecheck + related tests), stops after the same check fails twice, and reports blocked actions instead of working around them.
- **plan-verifier** gives every plan element and spec criterion its own row and status (`MET / PARTIAL / NOT MET / NOT VERIFIABLE / DEFERRED`), with evidence from code it quotes or commands it re-ran. No generic advice. In `final` mode it runs the full suites: the only time they run in the pipeline.

## Project configuration

Optional. Create `.claude/sdd-engineering.json` in your project (an example is in [`templates/sdd-engineering.json`](templates/sdd-engineering.json)):

```json
{
  "specRoots": ["docs/specs", "packages/api/specs", "packages/web/specs"],
  "plansDir": "docs/plans",
  "retrosDir": "docs/retros",
  "verify": {
    "typecheck": "pnpm typecheck",
    "testRelated": "pnpm exec vitest related --run",
    "testFull": "pnpm test",
    "testIntegration": "pnpm exec vitest run .it.test"
  },
  "protectedPaths": ["migrations/meta/*", "src/generated/*"]
}
```

| Key | Default | Used by |
|-----|---------|---------|
| `specRoots` | `["docs/specs"]` | spec-creator and its guard. The first root holds the registry `README.md` and cross-package specs. Others are per-package roots |
| `plansDir` | `docs/plans` | planner (plan file path), run-plan (reports in `PLAN-NN/reports/`), workflow-retro |
| `retrosDir` | `docs/retros` | workflow-retro (non-plan retros, `ledger.jsonl`) |
| `verify.*` | none (taken from `CLAUDE.md` or `package.json` scripts) | planner (step Verify and Final verification), implementer, plan-verifier. The verifier's guard also allows these exact commands, with extra arguments appended. Keep each to one command, without `&&` |
| `protectedPaths` | none | implementer and spec-creator guards: extra paths they may never write (bash globs, relative to the repo root) |

Describe your layout and conventions in `CLAUDE.md` too: where routes, services, repositories, shared contracts and frontend routes live; your integration-test naming; e2e data. The agents read it first, and map the skills' generic layout onto yours.

## Guard hooks

Claude Code ignores `hooks:` in a plugin agent's frontmatter, so the guards are registered for the whole session in [`hooks/hooks.json`](hooks/hooks.json). Each script reads `agent_type` from the hook input and exits at once unless the caller is the agent it protects. **Your main session and other agents are never affected.**

| Script | Protects | Mode | Blocks |
|--------|----------|------|--------|
| [`implementer-guard.sh`](hooks/implementer-guard.sh) | `implementer` | Denylist | git and `gh` state changes; package installs; DB migrate/seed/push; docker teardown; `curl`/`wget`/`ssh`; `.env` and secrets access; writes outside the repo or into `.git/`, `.claude/`, lockfiles, env files and `protectedPaths` |
| [`write-scope-guard.sh spec-creator`](hooks/write-scope-guard.sh) | `spec-creator` | implementer-guard + path allowlist | everything above, plus any write that isn't `*.md` under a spec root. **Module lock:** the first spec write pins the session (and subagent) to that root. Each root's `README.md` stays writable. Bash is read-only |
| [`readonly-guard.sh verify`](hooks/readonly-guard.sh) | `plan-verifier` | Allowlist, fail-closed | every write tool; any Bash outside read-only git and inspection commands and test/typecheck commands (no `-u`, `--coverage` or watch mode) |
| [`readonly-guard.sh inspect`](hooks/readonly-guard.sh) | `implementation-planner` | Allowlist, fail-closed | as above, without test/typecheck commands |

- The guards need `jq`. Without it, they block the protected agent's tool calls (fail-closed) and still let everything else through.
- A blocked agent stops and reports the block. It doesn't try another route.
- They are written for macOS bash 3.2 and Linux bash.
- Test them after any change: `bash plugins/sdd-engineering/hooks/guards.test.sh` (112 table-driven cases, including the agent filter and the no-`jq` path). `readonly-guard.sh` is shared with `architecture-review`: change both copies. CI fails if they differ.

## Where the tokens go, and what keeps them down

| Cost driver | Control |
|-------------|---------|
| Full test suites | Run once, at Gate 2. The implementer runs related tests only, excluding integration tests unless DB code changed |
| Test output in context | Every command ends with `2>&1 \| tail -n N` |
| One implementer context for the whole plan | One fresh implementer per wave (`maxTurns: 60`), and a fresh one per fix round |
| Full skill text loaded per step | The planner quotes the rules under *Constraints*. The implementer loads a skill only when *Constraints* don't settle a decision |
| Plan and reports pasted into prompts | Passed by path from `<plansDir>/` |

`/sdd-engineering:workflow-retro` measures all of this from the session logs, so you can see whether a change to an agent made runs cheaper. The measured costs per run are in [COST-BASELINE.md](../../docs/COST-BASELINE.md).

## Reports and their consumers

When you change a report format, update its consumers in the same pull request. That's a **major** version bump.

| Format | Produced by | Consumed by |
|--------|-------------|-------------|
| Spec (template, IDs) | spec-creator | implementation-planner (*Satisfies*, coverage), plan-verifier (spec traceability), [`templates/spec-registry.md`](templates/spec-registry.md), [`templates/SPEC-00-example.md`](templates/SPEC-00-example.md), [the eval rubric](evals/spec-creator/README.md) |
| Development Plan (waves, *Existing / New tests*, *Plan file*, `security-review:`) | implementation-planner | implementer, plan-verifier, run-plan, [`templates/plan-template.md`](templates/plan-template.md) |
| Implementation Report (`FIXED`, *Handoff for new tests*) | implementer | plan-verifier, run-plan |
| Verification Report (modes, `DEFERRED`, `COMPLETENESS:` prefix) | plan-verifier | run-plan, workflow-retro |
| Architecture Review | architecture-review | run-plan, workflow-retro |

## Limits

- **No test-writer or doc-writer in v1.** New tests and feature docs are written after `run-plan`, by hand or in a single-agent session. Until then, Gate 2 marks test-based rows `DEFERRED`.
- Agents that run as subagents can't ask you questions. They return `NEEDS_CLARIFICATION`, and the main thread relays.
- The guard allowlists are pattern-based. They stop accidents and casual prompt injection, not a determined attacker with shell access. Review hooks like any other code ([SECURITY.md](../../docs/SECURITY.md)).
- `workflow-retro` cost figures come from [`skills/workflow-retro/prices.json`](skills/workflow-retro/prices.json). Update it when prices change.

## Testing and maintenance

- **Hooks:** `bash plugins/sdd-engineering/hooks/guards.test.sh`, and add a case for each new rule.
- **spec-creator:** run the [eval set](evals/spec-creator/README.md) after every prompt change, and log the result in the PR.
- **Agents load:** `claude --plugin-dir ./plugins/sdd-engineering --debug`, then `/agents`. Invalid YAML in the frontmatter (e.g. an unquoted `: ` in `description`) stops an agent loading without a clear error.
- When you change the order of pipeline stages, update [`skills/run-plan/SKILL.md`](skills/run-plan/SKILL.md) and the diagram above together.
- When `engineering-paved-path` renames a skill, update [`docs/skill-routing.md`](docs/skill-routing.md) and the skill tables in `spec-creator` (§3), `implementation-planner` (§5) and `implementer` (§4).
- Record every change in [CHANGELOG.md](CHANGELOG.md) and bump `version` in `.claude-plugin/plugin.json` and the marketplace entry.

## Credits

Ported from `carryMeOhio/dev-digest-ai` (`.claude/agents/`, `.claude/skills/execute-plan`, `.claude/skills/workflow-retro`), MIT licence. The rules draw on Claude Code's sub-agent and skills docs, Anthropic's *Building effective agents*, EARS (Mavin et al.), fitness functions (*Building Evolutionary Architectures*) and LLM-as-judge research. The full source list is in the original repo's `.claude/agents/README.md`.
