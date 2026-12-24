# Plugin guidelines

How to build a plugin for this marketplace. Use [`plugins/git-workflow`](../plugins/git-workflow) as a minimal example, and [`plugins/sdd-engineering`](../plugins/sdd-engineering) for agents, hooks and dependencies. For the full format, see the [Claude Code plugin docs](https://code.claude.com/docs/en/plugins/create-marketplace).

## Layout

```
plugins/<name>/
├── .claude-plugin/
│   └── plugin.json          # name, version, description, author (+ dependencies)
├── README.md                # what it does, how to use it (see README below)
├── CHANGELOG.md             # one "## [x.y.z] - date" section per version
├── skills/
│   └── <skill>/
│       └── SKILL.md         # filename must be in capitals
├── agents/
│   └── <agent>.md
└── hooks/
    ├── hooks.json
    └── <script>.sh
```

Add only the folders you use, such as `skills/`, `commands/`, `agents/` or `hooks/`.

## Naming

- Use lowercase kebab-case for plugins, skills and agents: `git-workflow`, `pr-description`.
- Use the same plugin name for the folder, `plugin.json` and the `marketplace.json` entry.
- Name a plugin after an area of work, not a single skill, so related skills can join it later.
- Users and other plugins reach your components by namespace: `/<plugin>:<skill>`, `<plugin>:<agent>`.

## plugin.json

```json
{
  "name": "<name>",
  "version": "1.0.0",
  "description": "One sentence on what the plugin is for",
  "author": { "name": "carryMeOhio" },
  "dependencies": [
    { "name": "<other-plugin-in-this-marketplace>", "version": "^1.0.0" }
  ]
}
```

- **`version` is required** and follows semver. Bump it in every pull request that changes the plugin. See [RELEASES.md](RELEASES.md#versions) for which part to bump.
- **`dependencies`** is optional. List the plugins whose skills or agents yours uses, with a caret range on their current major (`^1.0.0`). Installing your plugin installs them too. A bare name resolves in this marketplace.

## marketplace.json entry

```json
{
  "name": "<name>",
  "source": "./plugins/<name>",
  "version": "1.0.0",
  "description": "Same sentence as plugin.json",
  "author": { "name": "carryMeOhio" },
  "category": "development"
}
```

`version` and `description` must match `plugin.json`. CI checks this with [`scripts/check-plugins.mjs`](../scripts/check-plugins.mjs). Use [`scripts/bump-version.mjs`](../scripts/bump-version.mjs) to change both at once.

## Dependencies between plugins

Put reusable material in its own plugin, and depend on it instead of copying it:

| Plugin | Role | Depends on |
|--------|------|------------|
| `engineering-paved-path` | reusable stack skills | none |
| `research-tools` | reusable `researcher` agent | none |
| `architecture-review` | reusable `architecture-reviewer` agent | `engineering-paved-path` |
| `sdd-engineering` | the SDD pipeline | all three above |

- Refer to another plugin's components by namespace: "load `engineering-paved-path:onion-architecture`", "spawn `architecture-review:architecture-reviewer`". Never by file path: users' plugin caches live in different places.
- Declare every plugin you refer to, even one you also get through another dependency, so the dependency is visible.
- For relative-path plugins like ours, Claude Code checks the range against the dependency's current `version` when it loads. If the range isn't satisfied, it disables the dependent plugin. So **a major bump of a dependency and the range update in its dependents ship in the same pull request.** CI fails otherwise.

## Skills

- Frontmatter needs `name` (same as the folder) and `description`.
- Claude decides when to use a skill from its `description`. Say what it does and when to use it, with the phrases people actually type: "Use when creating a PR or asked to summarize changes for a pull request".
- One skill, one job. Split a skill that does two unrelated things.
- Keep instructions short and concrete. Give an example of the output you want rather than adjectives.
- Put long reference material in separate files next to `SKILL.md` and link to them with relative links, so it loads only when needed.
- Run supporting scripts through `${CLAUDE_SKILL_DIR}`, e.g. `node "${CLAUDE_SKILL_DIR}/collect.mjs"`. Never through `.claude/skills/...`: that path doesn't exist when the skill comes from a plugin.

## Agents

- Frontmatter needs `name` and `description`. Set `tools`, `disallowedTools`, `model` and `maxTurns` deliberately: the tool list is the agent's real permission boundary.
- **Claude Code ignores `hooks`, `mcpServers` and `permissionMode` in a plugin agent's frontmatter.** Put hooks in the plugin's `hooks/hooks.json` instead (next section).
- Refer to plugin files in the agent body with `${CLAUDE_PLUGIN_ROOT}`, e.g. `${CLAUDE_PLUGIN_ROOT}/templates/spec.md`.
- Agents can't spawn agents. If one needs another, it reports what's needed and the main thread (or a skill like `run-plan`) spawns it.

## Hooks

- Register them in `hooks/hooks.json`, with commands as `"${CLAUDE_PLUGIN_ROOT}/hooks/<script>.sh"`.
- **Plugin hooks run for every tool call in every session where the plugin is enabled.** A hook meant for one agent must check `agent_type` in the hook input first and exit 0 for anyone else. Plugin agents report `agent_type` as `<plugin>:<agent>` (also when run with `claude --agent`). See [`readonly-guard.sh`](../plugins/architecture-review/hooks/readonly-guard.sh) for the pattern, including what to do when `jq` is missing.
- Ship a table-driven test next to the scripts (`hooks/guards.test.sh`). CI runs every `plugins/*/hooks/guards.test.sh`.
- Hooks run code on users' machines: they get extra review ([SECURITY.md](SECURITY.md#reviewing-plugins)).

## README

Every plugin's `README.md` covers, in this order:

1. What it is for, and when to use it.
2. Install, including what gets installed with it (dependencies).
3. Its components: a table of every skill, agent or command, with when Claude uses it on its own and how to call it explicitly.
4. Configuration and inputs, if any.
5. Safety: tools, guard hooks, what it may and may not do.
6. Limits, testing and maintenance.
7. Credits and licences for third-party material.

[`git-workflow`](../plugins/git-workflow/README.md) shows the minimum; [`sdd-engineering`](../plugins/sdd-engineering/README.md) shows the full form.

## Rules

- **Every change bumps `version`** (in `plugin.json` and the marketplace entry) and adds a `CHANGELOG.md` section. Without a bump, users never receive the change.
- **Renaming or removing a plugin** needs a `renames` entry in `marketplace.json`: `"old-name": "new-name"`, or `"old-name": null` if it is gone. Never delete old entries; users who installed the old name depend on them.
- **No project-specific content.** Plugins are public and used in many repositories: no hardcoded paths, package names, product names or rules from one project. Read project specifics from the project's `CLAUDE.md`, a config file, or the user's input.
- **No `CLAUDE.md` inside a plugin, and no Git LFS.** Claude Code loads neither.
- **No secrets** and nothing that only works on your machine (absolute paths, personal config). See [SECURITY.md](SECURITY.md).
- **Third-party material** needs a licence that allows redistribution, plus attribution and the licence text (e.g. a `THIRD_PARTY_LICENSES.md`). If there's no licence, link to it instead of copying it.
- **Hooks, MCP servers and scripts** need extra review; see [SECURITY.md](SECURITY.md#reviewing-plugins).

## Test locally

```bash
claude plugin validate --strict .
claude plugin validate --strict ./plugins/<name>
node scripts/check-plugins.mjs
bash plugins/<name>/hooks/guards.test.sh     # if the plugin has hooks
claude --plugin-dir ./plugins/<name>         # add --plugin-dir for each dependency too
```

In the session, run each command, and ask for things that should and shouldn't trigger each skill. For agents, check `/agents` lists them, and run `claude --debug` if one is missing.
