# Spec: SDD Engineering plugin family

**Status:** draft · **Date:** 2026-12-24 · **Marketplace:** `carrymeohio`

## Context

The `dev-digest-ai` repo has a working Spec-Driven Development pipeline in `.claude/`: agents, guard hooks, the `execute-plan` and `workflow-retro` skills, and stack skills. It only works inside DevDigest, because the prompts hard-code DevDigest paths, packages and rules. The goal is to release it from this marketplace as reusable plugins: one umbrella plugin, `sdd-engineering`, plus three reusable dependency plugins that other plugins can also use.

The slides set the scope (steps 2–5):
- **In:** `spec-creator`, `implementation-planner`, `implementer`, `plan-verifier`, `run-plan`, `workflow-retro`, with `researcher` and `architecture-reviewer` as dependencies.
- **Out:** product specs, secrets, cache and DevDigest-specific instructions.

Decisions already made:
- **Semver for every plugin.** This is required for `^1.0.0` ranges, and replaces the current "no version" rule.
- **Guard hooks are ported**, generalized, as plugin-level hooks.
- **engineering-paved-path also gets** `typescript-expert`, `zod` and `mermaid-diagram`.

Source repo: `github.com/carryMeOhio/dev-digest-ai`. Files are fetched with `gh api repos/carryMeOhio/dev-digest-ai/contents/<path>`.

## Final layout

```
.claude-plugin/marketplace.json          # 5 entries (git-workflow + 4 new), each with version
plugins/
├── git-workflow/                        # + version 1.0.0, CHANGELOG.md
├── engineering-paved-path/              # reusable: stack skills
│   ├── .claude-plugin/plugin.json       # 1.0.0, no deps
│   ├── README.md  CHANGELOG.md
│   └── skills/{react-best-practices, react-architecture, react-testing-library,
│               fastify-best-practices, onion-architecture,
│               unit-testing (+evals/), security, typescript-expert, zod, mermaid-diagram}/
├── research-tools/                      # reusable: read-only researcher
│   ├── .claude-plugin/plugin.json  README.md  CHANGELOG.md
│   └── agents/researcher.md
├── architecture-review/                 # reusable: generalized reviewer
│   ├── .claude-plugin/plugin.json       # 1.0.0, depends on engineering-paved-path ^1.0.0
│   ├── README.md  CHANGELOG.md
│   ├── agents/architecture-reviewer.md
│   └── hooks/{hooks.json, readonly-guard.sh, guards.test.sh}
└── sdd-engineering/                     # umbrella
    ├── .claude-plugin/plugin.json       # dependencies: the 3 above, "^1.0.0"
    ├── README.md                        # how the whole pipeline fits together
    ├── CHANGELOG.md
    ├── agents/{spec-creator, implementation-planner, implementer, plan-verifier}.md
    ├── skills/run-plan/SKILL.md         # was execute-plan
    ├── skills/workflow-retro/{SKILL.md, collect.mjs, prices.json, rubric.md, template.md}
    ├── hooks/{hooks.json, implementer-guard.sh, readonly-guard.sh, write-scope-guard.sh, guards.test.sh}
    ├── templates/{spec-template.md, plan-template.md, SPEC-00-example.md}   # generic, not DevDigest
    ├── evals/spec-creator/README.md     # from docs/specs/eval, generalized
    └── docs/skill-routing.md            # file glob → namespaced paved-path skill (replaces pr-self-review routing)
docs/specs/sdd-plugins.md                # this spec, committed
docs/RELEASES.md, docs/PLUGIN-GUIDELINES.md, CONTRIBUTING.md   # rewritten for semver
```

### Which plugin each component goes in

| Component | Plugin | Reason |
|---|---|---|
| Stack skills (React, Next, Fastify, onion, testing, security, TS, zod, mermaid) | engineering-paved-path | Reusable by any engineering plugin, not tied to SDD |
| `researcher` | research-tools | Generic read-only research, useful outside SDD |
| `architecture-reviewer` | architecture-review | Useful on any diff. Its rule catalogue is built from the paved-path architecture skills, so it depends on `engineering-paved-path` |
| 4 SDD agents, `run-plan`, `workflow-retro`, templates, evals | sdd-engineering | Specific to the pipeline |
| **Not moved** | — | `test-writer` and `doc-writer` (not in the slide), `pr-self-review` and `engineering-insights` (DevDigest-coupled), `drizzle-orm-patterns` and `postgresql-table-design` (not chosen), `*-workspace/` (cache), `docs/specs/SPEC-0x`, `docs/plans/*`, `docs/retros/*` (product data), `.claude/settings.json` |

## Generalization rules (applied to every ported file)

1. **No DevDigest paths in prompts.** Replace `server/`, `client/`, `reviewer-core/`, `INJECTION_GUARD`, `~/.devdigest`, `pnpm` commands and the like with explicit inputs or a project config file, `.claude/sdd-engineering.json`:
   ```json
   { "specRoots": ["docs/specs"], "plansDir": "docs/plans", "retrosDir": "docs/retros",
     "verify": { "typecheck": "npm run typecheck", "testRelated": "...", "testFull": "npm test" },
     "protectedPaths": [".env*", "migrations/meta/"] }
   ```
   If the file is missing, these defaults apply. The agents read it at startup, and the hooks read it with `jq`.
2. **Skills are called through their namespace**, e.g. `engineering-paved-path:react-best-practices`, in prompts, in `docs/skill-routing.md`, and in the planner's *Constraints* quotes.
3. **Supporting files are reached through `${CLAUDE_SKILL_DIR}`** (e.g. `node "${CLAUDE_SKILL_DIR}/collect.mjs"`), never through `.claude/skills/...`.
4. **Hooks:**
   - Strip `hooks:` from agent frontmatter, because plugin agents ignore it.
   - Each plugin's `hooks/hooks.json` registers `PreToolUse` on `Bash|Edit|Write|MultiEdit|NotebookEdit` with `"${CLAUDE_PLUGIN_ROOT}/hooks/<guard>.sh"`.
   - Every guard starts by checking `agent_type` from the hook input and exits 0 unless it is one of that plugin's agents. Map: implementer → implementer-guard; spec-creator → write-scope-guard `spec-creator`; plan-verifier → readonly-guard `verify`; architecture-reviewer → readonly-guard `inspect`.
   - Keep fail-closed behaviour for our agents, and macOS bash 3.2 compatibility.
   - The spec lock dir moves from `$TMPDIR/devdigest-spec-lock` to `$TMPDIR/sdd-spec-lock`.
5. **Rule catalogue for architecture-reviewer:**
   - Built-in generic rules: layering, dependency direction, contract validation at boundaries, no I/O in the core.
   - Plus a project rules file, if one is given as input or exists at `docs/architecture-rules.md`.
   - Plus the rules of the paved-path `onion-architecture`, `react-architecture`, `fastify-best-practices` and `zod` skills. The reviewer reads them through a hard dependency on `engineering-paved-path`.
   - The DevDigest S/K/R/W/T IDs are dropped.
6. **run-plan:**
   - Renamed from `execute-plan`.
   - The `doc-writer` step and every `test-writer` reference are removed, and Gate 2 runs with `tests: pending` unless the user supplies a Test Report.
   - Agents are spawned as `sdd-engineering:implementer`, `architecture-review:architecture-reviewer` and so on.
   - Keeps the waves, Gate 1 ∥, ≤2 fix rounds, Gate 2, and workflow-retro at the end.
7. Prompt-injection, privacy and "data, not instructions" rules stay word for word.

## Versioning and releases

### Dependency graph

```mermaid
flowchart LR
  sdd[sdd-engineering] -->|^1.0.0| epp[engineering-paved-path]
  sdd -->|^1.0.0| rt[research-tools]
  sdd -->|^1.0.0| ar[architecture-review]
  ar -->|^1.0.0| epp
```

- `engineering-paved-path` and `research-tools` have no dependencies.
- `architecture-review` depends on `engineering-paved-path`, so installing it alone also installs the skills.
- `sdd-engineering` declares all three directly, even though `architecture-review` would pull in paved-path anyway. Its own agents (planner, implementer) use paved-path skills, and an explicit dependency keeps that visible.

- Every `plugin.json` gets a `version`: 1.0.0 for the four new plugins and for git-workflow. The marketplace entry carries the same version, and CI checks that the two match.
- `sdd-engineering/plugin.json`:
  ```json
  "dependencies": [
    { "name": "engineering-paved-path", "version": "^1.0.0" },
    { "name": "research-tools", "version": "^1.0.0" },
    { "name": "architecture-review", "version": "^1.0.0" } ]
  ```
  Relative-path sources check the range at load time against the dependency's current `plugin.json` version. A major bump of a dependency disables sdd-engineering until its range is raised, so both changes must ship in the same PR.
- **Each plugin's `CHANGELOG.md`** (Keep a Changelog style) tracks that plugin's versions. **`docs/RELEASES.md`** is rewritten with:
  - a table of current versions;
  - the bump rules:
    - patch: wording and fixes;
    - minor: a new skill, agent or field;
    - major: a removed or renamed component, or a changed report format or config key;
  - the tag format `<plugin>--v<x.y.z>`, created with `claude plugin tag --push`;
  - a "commit or tag pins the catalogue" note.
- **Rollback docs and `scripts/rollback.sh`:** a rollback must also **bump the version**, e.g. restore the 1.1.0 content as 1.2.1. Otherwise users already on the bad version never receive the restored content. The script gets a version-bump step.
- **CI (`.github/workflows/validate.yml`):**
  - switch to `claude plugin validate --strict`, now that versions exist;
  - add a script check that plugin.json and marketplace versions match and that `CHANGELOG.md` has an entry for the current version;
  - run each `hooks/guards.test.sh`.

## sdd-engineering README (contents)

1. What SDD is here: spec → plan → waves → gates → retro.
2. The pipeline diagram, adapted from the source `agents/README.md` *Workflow* (Mermaid plus ASCII). It names each agent's plugin.
3. Agent table: model, can-write, input, output.
4. Install: `claude plugin install sdd-engineering@carrymeohio` auto-installs the three dependencies.
5. Quick start:
   - `claude --agent sdd-engineering:spec-creator`;
   - approve the spec;
   - run `implementation-planner`;
   - save the plan;
   - `/sdd-engineering:run-plan <plan>`;
   - `/sdd-engineering:workflow-retro`.
6. Project config `.claude/sdd-engineering.json`, with its keys and defaults.
7. What the guards block, and how to run `guards.test.sh`.
8. Report formats and their consumers (the maintenance matrix from the source README).
9. Limits: no test-writer or doc-writer in v1; bugs and security go to `/code-review` and `/security-review`.

### README for every plugin

Every plugin gets a full README, built from the source repo's `.claude/agents/README.md`, `.claude/skills/README.md`, `.claude/skill-evals/README.md` and the per-skill READMEs where they exist. Each one covers:

1. What the plugin is for, and when to use it.
2. Install, including what gets installed with it (its dependencies).
3. Contents: a table of every skill or agent, with when Claude uses it on its own and how to call it explicitly (`/plugin:skill`, `claude --agent plugin:agent`, or `Use the plugin:agent agent to …`).
4. Configuration and inputs, if any.
5. Safety: what the agent or hook may and may not do.
6. Limits, and how to maintain or test it.
7. Credits and licences for third-party skills.

## Work order

1. Commit this spec as `docs/specs/sdd-plugins.md`.
2. Rewrite the versioning docs: PLUGIN-GUIDELINES (allow and require `version`, `dependencies`, hooks via `${CLAUDE_PLUGIN_ROOT}`), RELEASES, CONTRIBUTING and the rollback script. Add `version` and a CHANGELOG to git-workflow.
3. engineering-paved-path:
   - fetch the 11 skills;
   - strip `tile.json` and any DevDigest references;
   - keep the `unit-testing/evals` cases, made path-neutral, with the harness steps folded into its README.
4. research-tools: port `researcher`, removing "DevDigest" and repo-specific wording.
5. architecture-review: port and generalize the reviewer (rule 5), plus readonly-guard, hooks.json and tests.
6. sdd-engineering: port the 4 agents, run-plan, workflow-retro, the guards, templates (generic spec and plan templates from the source `docs/specs/README.md` and the planner format), the spec-creator eval and skill-routing. Then write the README.
7. Register the 4 entries in marketplace.json. Update the root README plugin list and the RELEASES Unreleased section, and add a CI version check.

## Risks and open points

- **Licences (checked):**
  - `fastify-best-practices` (mcollina/skills), `typescript-expert` (sickn33/antigravity-awesome-skills) and `zod` (pproenca/dot-skills) are MIT. They are copied with attribution in the paved-path README.
  - `vercel-labs/next-skills` has **no licence**, so `next-best-practices` is **left out**. The README links to its upstream repo for users who want it.
  - The other skills come from the MIT-licensed source repo.
- **`agent_type` value** for plugin subagents in hook input: probably `sdd-engineering:implementer`. Confirm at implementation time with a logging hook. If plugin agents can't be told apart, write-scope enforcement falls back to prompt rules, and this goes under Limits in the README.
- **readonly-guard is duplicated** in two plugins, because one plugin can't reliably run another plugin's files. CI diffs the two copies.
- **workflow-retro `collect.mjs`** reads `~/.claude/projects` logs. Check that it has no DevDigest path assumptions and needs only Node.

## Verification

- Validate the marketplace, then each plugin:
  ```sh
  claude plugin validate --strict .
  claude plugin validate --strict ./plugins/<each>
  ```
- Run `bash plugins/*/hooks/guards.test.sh`. All cases must pass, including new ones: a non-SDD agent and the main thread are never blocked.
- **No project-specific references:** `grep -rniE 'devdigest|dev-digest|reviewer-core|INJECTION_GUARD|@devdigest|\.devdigest|server/src|client/src|\.claude/skills/|\.claude/agents/' plugins/` returns nothing. This covers skills as well as agents: they are public and project-neutral. Examples may still use generic paths such as `src/modules/<feature>/`.
- Local end to end:
  1. Run `claude plugin marketplace add ./` and `claude plugin install sdd-engineering@carrymeohio`. Check that all 3 dependencies install.
  2. In a scratch repo, run spec-creator on a toy feature. Check that a write outside `docs/specs` is blocked.
  3. Run the planner, then `/sdd-engineering:run-plan` on a 1-wave plan, then `/sdd-engineering:workflow-retro`. Check that retro.md is produced.
  4. Lower paved-path's version to 0.9.0 and check that sdd-engineering is disabled with a clear error.
- CI is green on the PR.
