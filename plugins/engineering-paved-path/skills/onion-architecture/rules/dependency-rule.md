# The Dependency Rule

> **Source code dependencies only point inward.** Outer rings may depend on inner rings; inner rings must not know about outer rings.

Every other rule in this skill falls out of this one. Enforce it and the architecture holds; break it and the layers collapse.

## What "inward" means in the reference layout

| Ring | Example files | Allowed imports |
|---|---|---|
| Domain (innermost) | shared contracts package, `src/domain/**/types.ts`, `src/modules/*/types.ts` | The schema library (e.g. Zod). Standard TS/JS primitives. **No** ORM, **no** HTTP framework, **no** `node:*`, **no** `fetch`. |
| Domain Services | `src/domain/**` or a core package | The schema library. The Domain ring. Ports it declares. **No** HTTP, DB or filesystem imports. |
| Application Services | `src/modules/*/service.ts` | Domain ring. Domain Services. Port interfaces (resolved through the container). The application error type (e.g. `AppError`). |
| Infrastructure + Presentation (outer) | `src/modules/*/routes.ts`, `src/modules/*/repository.ts`, `src/adapters/**` | Anything the ring above allows, plus SDKs, the HTTP framework, the ORM, `node:*`. |

## Good vs bad imports

**Good**: the service depends on a port interface.

```ts
// src/modules/reviews/service.ts
import type { LLMProvider } from '../../domain/ports.js';
import type { Container } from '../../platform/container.js';

export class ReviewService {
  constructor(private readonly container: Container) {}

  async run(input: StartReviewInput) {
    const llm = await this.container.llm('default'); // container resolves the port
    // ...
  }
}
```

**Bad**: the service imports a concrete adapter.

```ts
// src/modules/reviews/service.ts
import { OpenAIProvider } from '../../adapters/llm/openai.js'; // ❌ outer ring
```

Fix: depend on `LLMProvider`; let `platform/container.ts` instantiate the concrete class.

**Bad**: a domain file imports ORM inference.

```ts
// src/modules/reviews/types.ts
import type { reviews } from '../../db/schema/reviews.js'; // ❌
export type Review = typeof reviews.$inferSelect;
```

Fix: declare the domain type by hand. Let the repository map rows to it.

## The exemplar test

The purest module in the codebase (often the domain core) is the yardstick. It:

- Imports zero outer-ring modules.
- Receives its ports (LLM, clock, storage) by argument.
- Can be unit-tested with no Docker, network or keys.

When in doubt about whether a dependency points inward, open a file in that core and check: would this import survive there? If not, it belongs further out.
