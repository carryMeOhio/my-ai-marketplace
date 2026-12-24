# architecture-review

A read-only **architecture-reviewer** agent. It checks a change (your branch diff plus uncommitted and untracked files, or the paths you give it) against architectural boundary rules: backend layering and DI, frontend structure, shared-contract purity, test placement, and your project's own rules. It reports only violations it can quote, and lists every rule it checked that held.

It is deliberately narrow. It does **not** review bugs, security, style, performance or test quality. Use `/code-review` and `/security-review` for those.

## Install

```bash
claude plugin marketplace add carryMeOhio/my-ai-marketplace   # once
claude plugin install architecture-review@carrymeohio
```

Installing it also installs **`engineering-paved-path`** (`^1.0.0`). The reviewer's rules come from that plugin's `onion-architecture`, `react-architecture`, `fastify-best-practices` and `zod` skills. `sdd-engineering` installs this plugin as a dependency and runs the reviewer at Gate 1.

## Using it

| How | Example |
|-----|---------|
| As a subagent (usual) | "Use the architecture-review:architecture-reviewer agent to review my branch" |
| Specific paths | "…to review src/modules/billing/ and src/platform/container.ts" |
| Different base | "…against release/2026-12 instead of origin/main" |
| With hot spots | "…focus on the notes for reviewers in docs/plans/PLAN-04-export.md" |
| As the main thread | `claude --agent architecture-review:architecture-reviewer` |

Give it facts (paths, a base, plan notes), not your conclusions. A fresh reviewer that hasn't seen your reasoning is the point.

## What it checks

| Bucket | Rules | Source |
|--------|-------|--------|
| **Backend** | B1–B13: routes don't touch repositories or the ORM; services depend on ports, not adapters; no framework types, `process.env` or HTTP errors in services; no cross-module internals; adapters built only in the composition root; validation on every route; no migrations on boot; no shared mutable singletons; the domain core imports nothing from the outer ring | `onion-architecture`, `fastify-best-practices` |
| **Contracts** | C1–C3: shared schemas stay framework-free; vendored copies don't drift; no hand-written duplicates of shared types | `onion-architecture`, `zod`, `react-architecture` |
| **Frontend** | F1–F8: thin route entries; colocated feature components; no cross-feature imports; shared code never imports features; fetching only through the data layer; no business logic in JSX; no server-only imports in client components; no new import cycles | `react-architecture` |
| **Tests** | T1: tests that need a real DB or network are named and placed as integration tests | `onion-architecture` |
| **Project** | P1…Pn: your rules, read from caller input, `docs/architecture-rules.md` or the constraints in `CLAUDE.md` | your repo |

Severity is `CRITICAL / WARNING / SUGGESTION`. Any CRITICAL makes the verdict `BLOCKED`. The reviewer may move a default severity by one level, with a reason.

### Adding your own rules

Create `docs/architecture-rules.md` with one rule per bullet or table row, and say what a violation looks like:

```markdown
## Billing
- Only `src/modules/billing/` may import the Stripe SDK. (CRITICAL)
- Money amounts are integers in minor units; no `number` fields named `*Amount` with decimals in contracts. (WARNING)
```

The reviewer numbers them `P1…Pn`, checks each one, and lets a project rule override a generic rule it contradicts. It also maps the generic layer names onto your layout from your `CLAUDE.md`, so describe your folder structure there.

## The report

```
# Architecture Review: <branch>
**Verdict:** BLOCKED (1 CRITICAL) · **Base:** origin/main @ 1a2b3c4 · **Files:** 7 (2 untracked)
## Routing                 file → bucket → rule sources read; project rules found; layer mapping
## Findings                [SEVERITY] ID — path:line, quoted code, rule + source, Why, Fix direction
## Checked, no violation   every other rule, with how it was checked (or N/A)
## Outside remit           ≤3 bullets for other reviewers
## Not checked             what it couldn't settle, and what would
```

The *Checked, no violation* list counters the tendency of reviewers to always find *something*: every rule appears exactly once.

## Safety

| | |
|---|---|
| Model | Sonnet (for high-risk changes, spawn it with a `model: opus` override) |
| Tools | `Read, Grep, Glob, Bash, Skill` (skills only to read the paved-path rules) |
| Denied | `Write, Edit, NotebookEdit, Agent, WebFetch, WebSearch, AskUserQuestion` |
| Turn limit | 60 |
| Guard hook | [`hooks/readonly-guard.sh`](hooks/readonly-guard.sh) `inspect`. It blocks every write tool and allows only a fail-closed Bash allowlist: read-only `git`, `ls`, `cat`, `grep`, `find` without `-exec`/`-delete`, `jq`, and `sort`/`uniq` as filters. No redirection, no command substitution except `$(git merge-base|rev-parse …)` |

The hook is registered for the whole session in [`hooks/hooks.json`](hooks/hooks.json), because Claude Code ignores `hooks:` in a plugin agent's frontmatter. The script reads `agent_type` from the hook input and exits at once for any caller other than `architecture-review:architecture-reviewer` (or a project-level copy named `architecture-reviewer`). Your main session and other agents are never affected.

It needs `jq`. Without `jq`, the hook blocks the reviewer's tool calls (fail-closed) and still lets everything else through.

## Limits

- It doesn't fetch, so `origin/main` may be stale. It reports the base SHA it used.
- Above about 60 changed files, it reviews hot spots and contracts first and lists the rest under *Not checked*.
- Checks are done by reading and grepping. It doesn't run dependency-cruiser or ESLint. If you have them, run them in CI as well.
- To read a skill's rule files it needs read access to the plugin cache. If that is denied, it falls back to the catalogue text and says so.

## Maintenance

- After editing [`hooks/readonly-guard.sh`](hooks/readonly-guard.sh), run `bash plugins/architecture-review/hooks/guards.test.sh`. Every case must pass. The same file is used by `sdd-engineering`: copy your change there too. CI fails if the copies differ.
- When `engineering-paved-path` renames a skill or a rule file, update the routing table (§4) and the *Source* column (§5) in [`agents/architecture-reviewer.md`](agents/architecture-reviewer.md). If its major version changes, raise the dependency range in `plugin.json` in the same pull request.
- Record changes in [CHANGELOG.md](CHANGELOG.md) and bump `version`.
