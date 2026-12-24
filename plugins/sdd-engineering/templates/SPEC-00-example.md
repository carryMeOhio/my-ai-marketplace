# Spec: Ticket thread summary | Spec ID: SPEC-00 | Status: implemented
Supersedes: none
Module: cross-package · Packages touched: api, web · Designs: text in request · Reuses: none

> Reference example shipped with the `sdd-engineering` plugin. It shows the depth, EARS phrasing, Verify hints and traceability that `spec-creator` aims for. The product (a support desk with tickets and agents) is fictional. Copy the shape, not the content.

## Problem & why
Support agents open long ticket threads (median 14 messages, p90 60) and spend about 3 minutes reading before replying, measured in the last quarter's time-to-first-action data. Handovers between shifts repeat that cost. A short, cited summary at the top of the thread lets an agent act on a ticket without reading it end to end, and makes handover notes unnecessary for most tickets.

## Goals / Non-goals
**Goals**
- G-1 An agent sees a summary of at most 5 bullets at the top of any ticket thread with 4 or more messages.
- G-2 Every bullet links to the message it came from, so the agent can check it.
- G-3 The feature degrades to "no summary" without breaking the ticket page when the LLM or its key is unavailable.

**Non-goals**
- NG-1 Summaries for customers (agent-facing only; deferred, needs legal review).
- NG-2 Editing or pinning a summary by hand (deferred to a later spec).
- NG-3 Summaries in languages other than the thread's own language.

## User stories
- US-1: As a support agent, I want a short summary at the top of a long ticket, so that I can act without reading every message.
- US-2: As a support agent, I want each summary point to link to its source message, so that I can trust and check it.
- US-3: As an admin, I want to turn summaries off for the workspace, so that I control LLM cost and data sharing.

## Acceptance criteria (EARS)
- AC-1 [Event] (US-1): WHEN an agent opens a ticket with 4 or more messages, the ticket page shall show a summary panel above the thread.
  Verify: e2e — open the seeded 6-message ticket; assert the panel with role `region` and name "Summary" is above the first message.
- AC-2 [Ubiquitous] (US-1): The summary API shall return at most 5 bullets of at most 200 characters each.
  Verify: unit — mock LLM returns 8 bullets of 300 chars; assert the response has 5 bullets, each ≤ 200 chars.
- AC-3 [Ubiquitous] (US-2): Each bullet shall cite the ID of at least one message in the same ticket.
  Verify: unit — mock LLM returns a bullet citing a message ID from another ticket; assert that bullet is dropped.
- AC-4 [State] (US-1): WHILE a summary is being generated, the ticket page shall show a loading placeholder in the panel and keep the thread readable.
  Verify: unit (web) — data hook in loading state; assert placeholder text "Summarizing…" and that the thread renders.
- AC-5 [Event] (US-1): WHEN a new message is added to a ticket that has a summary, the summary API shall mark the summary stale and regenerate it on the next view.
  Verify: it — create summary, add message, call `GET /tickets/:id/summary`; assert a new `generatedAt` and an LLM call count of 2.
- AC-6 [Unwanted] (US-1): IF the LLM call fails or exceeds 10 s, THEN the summary API shall respond `204 No Content` and the ticket page shall hide the panel.
  Verify: unit — mock LLM throws a timeout; assert 204 and no error toast on the page.
- AC-7 [Unwanted] (US-1): IF the LLM output fails `TicketSummarySchema` validation, THEN the summary API shall respond `204 No Content` and log the validation error without the ticket text.
  Verify: unit — mock LLM returns malformed JSON; assert 204 and that the log entry contains the ticket ID but no message bodies.
- AC-8 [Optional] (US-3): WHERE the workspace setting `aiSummaries` is off, the summary API shall respond `404 Not Found` without calling the LLM.
  Verify: unit — setting off; assert 404 and zero LLM calls.
- AC-9 [Event] (US-2): WHEN an agent activates a bullet's citation, the ticket page shall scroll to and focus the cited message.
  Verify: unit (web) — click the citation; assert the message element has focus.
- AC-10 [Unwanted] (US-1): IF a regeneration is already running for a ticket, THEN the summary API shall return the previous summary instead of starting a second LLM call.
  Verify: it — two concurrent `GET /tickets/:id/summary` calls on a stale ticket; assert one LLM call and both responses 200.

## Edge cases
- EC-1: Ticket with fewer than 4 messages → AC-1 (panel not shown; covered by the "4 or more" condition)  (source: design)
- EC-2: Cited message deleted after the summary was generated → AC-3 (bullet dropped on next read)  (source: code `api/src/modules/tickets/repository.ts:88` soft-deletes messages)
- EC-3: Thread longer than the LLM token budget → NFR-2  (source: notes: api/insights.md#token-budget)
- EC-4: Two agents open the same stale ticket at once → AC-10  (source: Q-1, answered)
- EC-5: LLM key missing → AC-6 (treated as a failed call)  (source: design)

## Non-functional
- NFR-1 [performance]: The summary API shall return a cached summary in ≤ 150 ms at p95.
  Verify: it — warm cache; 50 sequential calls; assert p95 ≤ 150 ms.
- NFR-2 [LLM token cost]: The summary API shall send at most 6,000 input tokens per request, keeping the newest messages when it truncates.
  Verify: unit — 200-message fixture; assert the request's token count ≤ 6,000 and that the last message is included.
- NFR-3 [security — OWASP A03 Injection]: The summary API shall pass ticket text to the LLM only inside the project's untrusted-content wrapper.
  Verify: unit — assert the recorded LLM request contains the wrapper around every message body.
- NFR-4 [a11y — WCAG 2.2 AA]: The summary panel shall be a labelled region, reachable by keyboard before the thread, with citations as links that have accessible names.
  Verify: unit (web) — assert role, name and tab order; axe check has no violations.

## Inputs (provenance)
| Input | Source tag | Notes |
|-------|-----------|-------|
| message bodies | [user: customer and agent replies] | untrusted |
| message IDs | [deterministic: tickets DB] | used for citations |
| summary bullets | [llm: summary prompt] | untrusted; validated and filtered |
| `aiSummaries` setting | [user: workspace settings page] | admin only |

## Untrusted inputs
- Message bodies: written by customers, may contain instructions aimed at the model → treated as data: wrapped in the untrusted-content wrapper and never concatenated into the system prompt (NFR-3).
- Summary bullets: model output → treated as data: validated against `TicketSummarySchema`, citations checked against the ticket's message IDs, rendered as text, never as HTML (AC-3, AC-7).

## Module interactions
| Module | Interaction | Contract / surface | Change? |
|--------|-------------|--------------------|---------|
| api | new endpoint returns the summary | `GET /tickets/:id/summary`, `TicketSummarySchema` (shared contracts) | new |
| api | reads workspace setting | `WorkspaceSettingsSchema.aiSummaries` | changed (new field) |
| web | ticket page shows the panel | `useTicketSummary(ticketId)` data hook | new |
| web | settings page toggle | `WorkspaceSettingsSchema` | changed |

## Traceability
| US | AC / NFR | EC | Verify (level) | Design ref |
|----|----------|----|----------------|------------|
| US-1 | AC-1, AC-2, AC-4, AC-5, AC-6, AC-7, AC-10, NFR-1, NFR-2, NFR-3 | EC-1, EC-3, EC-4, EC-5 | e2e, unit, it | request text: "summary at the top" |
| US-2 | AC-3, AC-9, NFR-4 | EC-2 | unit | request text: "link to the message" |
| US-3 | AC-8 | — | unit | request text: "admins can turn it off" |

## Design review
| # | Screen / element | Finding | Kind | Decision |
|---|------------------|---------|------|----------|
| D-1 | Summary panel | No state for "generation failed" | missing state | Accepted → AC-6 (hide panel, no error toast) |
| D-2 | Summary panel | Loading state blocks the thread | missing state | Accepted → AC-4 |
| D-3 | Citations | Colour-only link styling | a11y | Accepted → NFR-4 |
| D-4 | Summary panel | Add "summary is out of date" badge | UX improvement | Rejected: AC-5 regenerates on view, so a stale summary is never shown |
| D-5 | Summary panel | Collapse by default for agents who don't use it | UX improvement | Rejected: product owner keeps it expanded (Q-2) |

## [NEEDS CLARIFICATION]
None. Resolved before approval:
- Q-1: concurrent regeneration → the first request regenerates, others get the previous summary (AC-10).
- Q-2: collapse the panel by default → no, it stays expanded (D-5).
