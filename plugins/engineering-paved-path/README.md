# engineering-paved-path

The "paved path" for TypeScript engineering: a set of stack skills that tell Claude how to write, structure, test and secure React and Fastify code. They hold no workflow of their own. Claude loads one when the task matches it, and other plugins point their agents at them.

Used by:
- [`architecture-review`](../architecture-review/README.md), whose rule catalogue is built from `onion-architecture`, `react-architecture`, `fastify-best-practices` and `zod`;
- [`sdd-engineering`](../sdd-engineering/README.md), whose planner quotes these rules into every plan step and whose implementer loads them per step.

## Install

```bash
claude plugin marketplace add carryMeOhio/my-ai-marketplace   # once
claude plugin install engineering-paved-path@carrymeohio
```

You rarely need to install it by hand: installing `architecture-review` or `sdd-engineering` installs it as a dependency.

## Skills

Claude picks a skill on its own from its description when your request matches it, for example "split this component" or "add a Fastify route". To load one explicitly, type `/engineering-paved-path:<skill>`, or name it in a prompt: "follow engineering-paved-path:onion-architecture".

| Skill | Area | What it covers | Claude uses it when you… |
|-------|------|----------------|--------------------------|
| [`react-best-practices`](skills/react-best-practices/SKILL.md) | Frontend | React anti-patterns, state management, hook rules, performance, data fetching | write, review or refactor components and hooks |
| [`react-architecture`](skills/react-architecture/SKILL.md) | Frontend | Folder structure, component breakdown, where constants, helpers, hooks and business logic live, import boundaries, barrels, Next.js App Router colocation | create files, ask "where should this go?", split a component |
| [`react-testing-library`](skills/react-testing-library/SKILL.md) | Frontend | RTL with Vitest: user-flow tests, query priority, `userEvent`, MSW, async patterns | write or set up component and hook tests |
| [`fastify-best-practices`](skills/fastify-best-practices/SKILL.md) | Backend | Routes, plugins, JSON-schema validation, hooks, errors, logging, auth, CORS, performance, deployment | build or debug a Fastify server |
| [`onion-architecture`](skills/onion-architecture/SKILL.md) | Backend | The Dependency Rule, ports and adapters, composition root, module layout, unit vs integration split, 12 anti-patterns | add a backend module, decide route vs service vs repository, review layering |
| [`unit-testing`](skills/unit-testing/SKILL.md) | Full-stack | Hermetic unit tests: fixed clock, cleanup, mock only at I/O boundaries, mock LLM provider, no dynamic snapshots, a comment before each assertion | write, review or fix a unit test |
| [`security`](skills/security/SKILL.md) | Full-stack | OWASP Top 10:2025, auth and authorization, injection, uploads, secrets, API endpoints | handle user input, auth, uploads or secrets, or review for vulnerabilities |
| [`typescript-expert`](skills/typescript-expert/SKILL.md) | Full-stack | Type-level programming, tsconfig, performance, monorepos, migrations, tooling (includes a diagnostic script) | hit type errors, tune tsconfig, write advanced types |
| [`zod`](skills/zod/SKILL.md) | Full-stack | Zod schemas, `safeParse`, error handling, composition, refinements, performance (42 rules in `references/`) | define or validate schemas |
| [`mermaid-diagram`](skills/mermaid-diagram/SKILL.md) | Docs | Flowcharts, sequence, class, ER and state diagrams in Markdown, with a validation checklist | ask for a diagram of a flow, architecture or data model |

### How they fit together

- **Architecture:** `onion-architecture` (backend) and `react-architecture` (frontend) decide *where* code goes. `fastify-best-practices`, `react-best-practices` and `zod` decide *how* it is written there.
- **Testing:** `unit-testing` sets the rules every unit test follows. `react-testing-library` adds the component-level patterns, and `onion-architecture/rules/testing.md` draws the line between unit and integration tests.
- **Security** applies across both sides. Use it on every endpoint that takes user input.

### Project conventions come first

The skills describe a generic layout (`src/modules/<feature>/`, `app/<route>/_components/`, …). In an existing project, Claude first maps each rule onto the project's own structure, from its `CLAUDE.md` or existing code, and follows the project's names. Put your layout in `CLAUDE.md` to make this reliable.

## Testing the skills

`unit-testing` ships an eval set in `skills/unit-testing/evals/`: three cases (fixed clock, stale review, fetch retry at the I/O boundary). Each case has a `prompt.md`, fixtures in `files/` and one assertion per file in `graders/`. To run them with LLM judging:

```bash
cd plugins/engineering-paved-path/skills/unit-testing
claude plugin eval . --scaffold --allow-tools Write,Edit,Bash
```

Each case costs real model runs. To compare against a baseline, run the same cases in a session where the skill is disabled.

For the other skills, check triggering by hand: `claude --plugin-dir ./plugins/engineering-paved-path`, then ask for things that should and shouldn't load each skill.

## Not included

- **Next.js:** `next-best-practices` from `vercel-labs/next-skills` is not bundled, because that repo publishes no licence. If you want it, get it from [its repo](https://github.com/vercel-labs/next-skills). `react-architecture` still covers App Router file layout.
- **Database skills** (Drizzle, PostgreSQL table design) are left out for now.

## Credits

`fastify-best-practices` (Matteo Collina, `mcollina/skills`), `typescript-expert` (`sickn33/antigravity-awesome-skills`) and `zod` (`pproenca/dot-skills`) are MIT-licensed upstream skills. The rest come from `carryMeOhio/dev-digest-ai` (MIT). All were adapted to be project-neutral. The full licence texts are in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md), and the version history is in [CHANGELOG.md](CHANGELOG.md).
