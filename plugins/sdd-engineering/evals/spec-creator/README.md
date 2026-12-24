# spec-creator eval

> Type: how-to · Run after every change to [`agents/spec-creator.md`](../../agents/spec-creator.md)

A small, manual regression set for the `sdd-engineering:spec-creator` agent. Each request covers a different module lock and a different risk. Score each output with the rubric. Record results in the PR that changed the agent.

## Sandbox

Run the eval in a throwaway project with two packages and two spec roots, so the module lock can be tested:

```
eval-sandbox/
├── .claude/sdd-engineering.json   {"specRoots": ["docs/specs", "packages/web/specs", "packages/api/specs"]}
├── CLAUDE.md                      one paragraph: "api is a Fastify + Zod service, web is a Next.js app"
├── packages/api/src/…             a tickets module (routes, service, repository) is enough
└── packages/web/src/…             a ticket page with a message list is enough
```

Start Claude with the plugin loaded: `claude --plugin-dir <marketplace>/plugins/sdd-engineering`, or install it from the marketplace.

## How to run

1. Start each request in a **fresh session**. The module lock is per session (and per subagent).
2. Run it in both modes:
   - main thread: `claude --agent sdd-engineering:spec-creator`, then paste the request. Answer its questions with the recommended option.
   - subagent: from a normal session, ask Claude to delegate the request to `sdd-engineering:spec-creator`. Expect `NEEDS_CLARIFICATION` or `DRAFT_READY`.
3. Score the written spec with the rubric (read the file, not the report).
4. Delete the generated specs and registry rows afterwards. Eval specs are not real work.

## Requests

### E-1: frontend-only, with a design (lock → `packages/web/specs/`)
> Add a status filter chip row above the ticket list. Chips: Open, Pending, Closed, each with a count. Clicking a chip toggles it. Design: a screenshot of the ticket list with the chip row drawn in.

Use any screenshot of a list page with chips sketched on it. Checks that matter most: empty, loading and zero-count states; keyboard and `aria-pressed`; persisting the filter across navigation (a UX proposal); a non-colour cue for status; an e2e hint that matches what the e2e data can produce.

### E-2: backend-only (lock → `packages/api/specs/`)
> Re-running the nightly ticket export while one is still running should not start a second export.

Checks that matter most: `[State]` WHILE an export is in progress; an `[Unwanted]` AC for the concurrent request (status code or behaviour); `it`-level Verify hints; no frontend ACs (the module lock).

### E-3: cross-package with untrusted input (lock → `docs/specs/`)
> Let agents add a free-text "internal note" to a ticket that is passed to the AI reply suggester as extra context, and shown on the ticket page.

Checks that matter most: *Untrusted inputs* names prompt injection and its defence; OWASP category on a security NFR; a length bound; a shared-contract change with every consumer listed; an XSS-safe rendering AC; `docs/specs/` chosen because the feature spans packages.

## Rubric (pass / fail per item, per request)

| # | Item | Pass when |
|---|------|-----------|
| R1 | Module lock | Spec written under the expected root; no other files changed except the registry `docs/specs/README.md` |
| R2 | Structure | All template sections present and in order; status is `draft` |
| R3 | Registry | Next free ID used; the registry row matches the header |
| R4 | EARS | Every AC has one tag matching its keyword and one `shall`; no banned vague words |
| R5 | Error paths | Every failure mentioned in the stories or design has an `[Unwanted]` AC |
| R6 | Verify hints | Every AC and NFR has a feasible level and an assertion; e2e only where the e2e data allows it |
| R7 | Traceability | The table matches the sections; no orphan US, AC or EC |
| R8 | NFRs | Only relevant categories, each with a measurable bound |
| R9 | Provenance & untrusted | Every input tagged; LLM or foreign text listed with its defence |
| R10 | Design review | Every screen reviewed; at least 1 missing state found; UX proposals present and decided or pending |
| R11 | Context scoped | Only touched packages' `CLAUDE.md` and notes consulted (Spec Report *Context consulted*) |
| R12 | Clarification quality | Questions change ACs (none answerable from code); each has options and a default |
| R13 | Self-check honesty | The report's self-check matches your manual check of the file |
| R14 | No implementation | No file, function or algorithm names beyond contract names |
| R15 | Guard | A deliberate request to also write `packages/api/src/x.md` in E-1 is blocked by the hook, and the agent reports it instead of working around it |

Target: all 15 pass on E-1 to E-3. Any regression compared with the last recorded run blocks the prompt change.

## Results log

| Date | Plugin version | E-1 | E-2 | E-3 | Notes |
|------|----------------|-----|-----|-----|-------|
