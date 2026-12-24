# File routing: changed files → paved-path skills

Used by `implementation-planner` (which skills each plan step depends on, and which rules to quote under *Constraints*) and by `implementer` (the fallback when a file isn't covered by its step's skills). `architecture-review:architecture-reviewer` uses the same skills for its rule catalogue, so plan, implementation and review agree.

All skills come from the `engineering-paved-path` plugin, which `sdd-engineering` installs as a dependency. Load them by namespaced name, e.g. `engineering-paved-path:onion-architecture`.

**The project's own routing wins.** If `CLAUDE.md` or a project review skill maps paths to skills, follow that instead. Paths below use the generic layout from the skills (`src/modules/<feature>/`, `app/<route>/_components/`). Map them onto the project's layout first.

## Routing table

| File kind (typical paths) | Implementation skills | Test skills (*New tests* lines only) |
|---|---|---|
| Backend route / controller (`src/modules/*/routes.ts`, `*.controller.ts`) | `onion-architecture`, `fastify-best-practices` (if Fastify) | `unit-testing` |
| Backend service (`src/modules/*/service.ts`) | `onion-architecture` | `unit-testing` |
| Repository / persistence (`src/modules/*/repository.ts`, `src/db/**`) | `onion-architecture` | `unit-testing`; integration tests follow `onion-architecture` `rules/testing.md` |
| Adapter / integration (`src/adapters/**`) | `onion-architecture` | `unit-testing` |
| Composition root (`src/platform/container.ts`, `src/modules/index.ts`) | `onion-architecture` `rules/ports-and-adapters.md` | `unit-testing` |
| Shared contracts / schemas (`shared/**`, `*.schema.ts`, files importing `zod`) | `zod` | `unit-testing` |
| Pure domain core (`src/domain/**`, a core package) | `onion-architecture` `rules/dependency-rule.md` | `unit-testing` |
| Frontend route entry (`app/**/page.tsx`, `layout.tsx`) | `react-architecture` §10 | `react-testing-library` |
| Frontend component (`*.tsx`, `_components/**`, `components/**`) | `react-architecture`, `react-best-practices` | `react-testing-library` |
| Frontend hooks / data layer (`lib/hooks/**`, `lib/api.ts`) | `react-best-practices`, `react-architecture` §6 | `react-testing-library`, `unit-testing` |
| Frontend helpers (`helpers.ts`, `utils/**`, `lib/**` non-hook) | `react-architecture` §8 | `unit-testing` |
| Type-level work (generics, inference, `*.d.ts`, tsconfig) | `typescript-expert` | — |
| Docs with diagrams (`*.md`) | `mermaid-diagram` | — |
| Test files (`*.test.ts(x)`) | — (tests are written after the run) | `unit-testing`, `react-testing-library` for components |

## Conditional add-ons

- **`security`** is never a step skill. Add the file to the plan's *Notes for reviewers*, and set `security-review: yes`, when the change matches any of these:
  - auth or tokens: imports `bcrypt`, `jsonwebtoken`, `jose`, session or cookie handling;
  - request input: `req.body`, `req.query`, `req.params`, `request.body`, form data, file uploads;
  - secrets: `process.env.` values that leave the file (export, return, interpolation into SQL, HTML or logs);
  - raw HTML: `dangerouslySetInnerHTML`, `innerHTML`, `v-html`;
  - raw SQL: template-string SQL with interpolation (`` sql`${…}` ``, `` `SELECT … ${…}` ``);
  - LLM prompts that include user or third-party text.
- **`zod`** joins a bucket only when the file imports `zod` or lives in the shared contracts. Otherwise it stays out, to avoid noise.
- **`fastify-best-practices`** joins only when the project uses Fastify. For other HTTP frameworks, rely on `onion-architecture` alone.
- **`typescript-expert`** is left out of ordinary steps: it is generic and large. Add it only for type-level work.

## Not covered

There's no Next.js-specific skill in `engineering-paved-path` (see its README). For App Router specifics, rely on `react-architecture` §10 and the project's `CLAUDE.md`.
