# Testing

Onion gives you a natural split: the inside is unit-tested in memory; the outside is integration-tested against real infrastructure.

## Unit tests (default, hermetic)

**Target:** services, the pure domain core, pure helpers.

**How:** build the app (or construct the service directly) with container overrides passing the test doubles from `src/adapters/mocks.ts`.

```ts
import { buildApp } from '../../app.js';
import { MockLLMProvider, MockGitHubClient } from '../../adapters/mocks.js';

const app = await buildApp({
  overrides: {
    llm: { default: new MockLLMProvider() },
    github: new MockGitHubClient(),
  },
});
```

No Docker. No keys. No network. Runs in milliseconds.

This is the Microsoft Learn Figure 5-10 pattern — unit tests exercise the inner rings with fakes substituted at the composition root.

**Command (Vitest):** `vitest run --exclude '**/*.it.test.ts'`

## Integration tests (`*.it.test.ts`)

**Target:** repositories, routes end-to-end, adapter correctness.

**How:** a real database, e.g. Postgres via testcontainers. Keep one shared harness (e.g. `test/helpers/pg.ts`) that spins up Postgres in Docker, runs migrations and seeds.

```ts
// src/modules/reviews/service.it.test.ts
import { setupTestDb } from '../../../test/helpers/pg.js';
// ...
```

**Naming invariant:** any test file that imports the database harness **must** use the `.it.test.ts` suffix. The default test command excludes this suffix; CI runs them separately so a missing Docker daemon doesn't break hermetic runs.

This is the Microsoft Learn Figure 5-11 pattern — tests that verify infrastructure correctness, not business rules.

**Command (Vitest):** `vitest run .it.test`

## Contract alignment

Zod schemas in the shared contracts package drive both request validation (Fastify route) and response serialization. The port between presentation and application is a single source of truth — do not duplicate these schemas client-side. The `fastify-type-provider-zod` integration ensures invalid input is rejected with 422 before the handler runs.

## Domain invariants

Some rules are enforced inward and no outer adapter may bypass them. For example, in an LLM-based review engine:

- a grounding step drops findings that do not cite a real diff line, and it is mandatory;
- the score is recomputed from surviving findings, and the model's self-reported score is ignored.

Moving rules like these outward (into a background job runner or a route) breaks the dependency rule: they are domain logic, not infrastructure. Unit-test them in the domain core.

## When a test needs an outer-ring dependency

If your "unit test" needs Docker, keys, or network, one of two things is true:

1. The code under test lives in the wrong ring — move it outward (an adapter) or inward (pure logic).
2. The test is actually an integration test — rename it `*.it.test.ts`.

Never add global env vars, real API calls, or `beforeAll` network fetches to a hermetic test file.
