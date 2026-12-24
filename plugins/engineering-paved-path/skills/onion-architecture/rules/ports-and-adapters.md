# Ports and adapters

A DI container is the practical application of ports-and-adapters.

## Definitions

- **Port**: an interface declared by an inner layer, naming what it needs without saying how.
- **Adapter**: an outer-ring class that implements a port against a real SDK, driver or network.

Ports live inward; adapters live outward. The composition root wires them together.

## Typical ports

Declared in `src/platform/container.ts` or the domain's `ports.ts`:

| Port | Role | Example adapters |
|---|---|---|
| `LLMProvider` | LLM completions (model-agnostic) | `OpenAIProvider`, `AnthropicProvider` |
| `GitHubClient` | GitHub API (PRs, repos, comments) | `OctokitGitHubClient` |
| `GitClient` | Local git (clone, diff, log) | `SimpleGitClient` |
| `SecretsProvider` | Read API keys / tokens | `EnvSecretsProvider`, `LocalFileSecretsProvider` |
| `AuthProvider` | Request auth context | `JwtAuthProvider`, `NoAuthProvider` (local dev) |
| `Clock` | Current time | `SystemClock` |

For each port, keep a test double next to the adapters (e.g. `src/adapters/mocks.ts` with `MockLLMProvider`, `MockGitHubClient`, …). Unit tests inject these through container overrides.

## The composition root

Two files, and only two, instantiate concrete adapters:

- `src/platform/container.ts`: the `Container` class with lazy getters per port.
- `src/modules/index.ts`: static module registry.

Everything else goes through the container. Services do not call `new OpenAIProvider()` directly. Routes do not call `new ReviewRepository()` directly.

## The DI pattern

Real wiring (production):

```ts
const app = await buildApp();
// app.container.llm('default') returns the real provider wired to the real key
```

Test wiring (hermetic):

```ts
const app = await buildApp({
  overrides: {
    llm: { default: new MockLLMProvider() },
    github: new MockGitHubClient(),
  },
});
// app.container.llm('default') now returns MockLLMProvider
```

Define a `ContainerOverrides` interface next to the `Container`. If you add a new port, extend it so tests can mock the port.

## Rules

1. **Interfaces live inward.** Define the port next to the code that consumes it, or in `platform/container.ts` if cross-cutting.
2. **Only the composition root instantiates adapters.** If you type `new SomeAdapter()` outside the composition root, you're probably off the path.
3. **Mocks implement the same port.** A mock that drifts from its interface is a bug.
4. **Adapters throw domain errors, not framework errors.** An adapter returning `httpErrors.notFound()` couples infrastructure to the HTTP framework; throw the application error type (e.g. `AppError`) instead.
