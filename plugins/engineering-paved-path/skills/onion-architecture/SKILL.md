---
name: onion-architecture
description: "Guides backend module design following Onion Architecture (clean / hexagonal, ports and adapters) in TypeScript services. Use when adding or restructuring a backend module, choosing where a piece of code belongs (route vs service vs repository vs adapter), designing a new port or adapter, wiring a DI container, or reviewing a module for layering violations. Covers the Dependency Rule, ports-and-adapters, the composition root, the unit/integration test split, and 12 concrete anti-patterns with fixes. Examples use Fastify, Drizzle and Zod. Trigger terms: onion architecture, clean architecture, hexagonal, dependency rule, ports and adapters, layered architecture, module structure, service vs repository, where should this code live, DI container, adapter pattern."
metadata:
  tags: architecture, backend, fastify, drizzle, modules, di, ports-adapters
---

## When to use

Trigger this skill when:

- Adding a new backend module (feature).
- Deciding where a piece of code belongs: route vs service vs repository vs adapter.
- Designing a new port (interface) or adapter (external integration).
- Reviewing a module for layering violations.
- Answering "service vs repository?", "where should this code live?", "why can't services import the ORM?".

## The Dependency Rule

> **Source code dependencies only point inward.** Outer rings may depend on inner rings; inner rings must not know about outer rings.

This is the single invariant that holds the architecture together. Every other rule in this skill is a corollary.

Sources: Palermo (2008), Uncle Bob (2012), Microsoft Learn. See [rules/references.md](rules/references.md).

## The four rings

```mermaid
flowchart LR
    subgraph Outer["Infrastructure + Presentation (outer ring)"]
        R[HTTP routes<br/>src/modules/*/routes.ts]
        A[Adapters<br/>src/adapters/**]
        DB[ORM repositories<br/>src/modules/*/repository.ts]
    end
    subgraph AppSvc["Application Services"]
        S[Services<br/>src/modules/*/service.ts]
    end
    subgraph DomSvc["Domain Services"]
        DS[Pure domain logic<br/>src/domain/** or a core package]
    end
    subgraph Domain["Domain"]
        D[Contracts + pure types<br/>shared schemas, module types.ts]
    end

    R --> S
    DB --> S
    A --> S
    S --> DS
    S --> D
    DS --> D
```

Arrows point **inward**: outer rings depend on inner rings, never the reverse. `Domain` has zero framework imports. `Infrastructure + Presentation` is the only place real SDKs, the HTTP framework, the ORM and `node:*` modules appear.

## Reference layout

The rule files use this layout. If the project already has its own, map each ring onto it first (its `CLAUDE.md` or existing modules usually show it), and follow the project's names.

| Onion ring | Reference location | Rule |
|---|---|---|
| Domain (entities, schema contracts, pure types) | a shared contracts package or `src/domain/`, plus local `types.ts` next to a module | No ORM imports. No HTTP framework imports. No `node:fs`, no `fetch`. |
| Domain Services | `src/domain/**` or a separate core package | Pure. Receives its ports (e.g. an `LLMProvider`) by argument. |
| Application Services | `src/modules/<name>/service.ts` | Depends only on port interfaces, resolved through the container. Unit-testable with plain object mocks. |
| Ports (interfaces) | Declared inward: next to the service that needs them, or in `src/platform/container.ts` for cross-cutting ones | Interface lives inward; implementation lives outward. |
| Infrastructure adapters | `src/adapters/<integration>/` (llm, github, secrets, …) | May import SDKs, `node:*`, network libs. Must implement a port. Test doubles live next to them (e.g. `src/adapters/mocks.ts`). |
| Persistence adapter | `src/modules/<name>/repository.ts` (+ optional `repository/*.ts` sub-repos) | **Only** place the ORM is imported inside a module. |
| Presentation | `src/modules/<name>/routes.ts` | Thin. Request/response schemas + a handler that calls the service through the container. |
| Composition root | `src/platform/container.ts` + `src/modules/index.ts` | Only place concrete adapters are instantiated. Tests pass overrides here. |

## Rule files

Read these in order for a new module; skim selectively for review or debugging.

- [rules/dependency-rule.md](rules/dependency-rule.md): the inward-only rule, with good and bad import examples.
- [rules/module-layout.md](rules/module-layout.md): idealised layout for `src/modules/<feature>/`.
- [rules/ports-and-adapters.md](rules/ports-and-adapters.md): ports inward, adapters outward; the DI container.
- [rules/testing.md](rules/testing.md): hermetic unit tests vs DB-backed integration tests.
- [rules/anti-patterns.md](rules/anti-patterns.md): 12 violations with one-line fixes.
- [rules/pragmatism.md](rules/pragmatism.md): when NOT to apply full onion (CRUD escape hatch).
- [rules/references.md](rules/references.md): the authoritative sources behind this skill.

## Core principles

- **Dependencies point inward.** Always.
- **Ports inward, adapters outward.** Services depend on interfaces; the container wires concrete adapters.
- **Databases and frameworks are details.** Not the centre. Swapping ORM or HTTP framework must not force domain changes.
- **Testability is a consequence.** If the service needs Docker, keys or network to run a unit test, something is in the wrong ring.
