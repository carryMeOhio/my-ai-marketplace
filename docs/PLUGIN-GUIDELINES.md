# Plugin guidelines

How to build a plugin for this marketplace. Use [`plugins/git-workflow`](../plugins/git-workflow) as a working example. For the full format, see the [Claude Code plugin docs](https://code.claude.com/docs/en/plugins/create-marketplace).

## Layout

```
plugins/<name>/
├── .claude-plugin/
│   └── plugin.json          # name, description, author
├── README.md                # what it does, its commands
└── skills/
    └── <skill>/
        └── SKILL.md         # filename must be in capitals
```

Add only the folders you use, such as `skills/`, `commands/`, `agents/` or `hooks/`.

## Naming

- Use lowercase kebab-case for plugins and skills: `git-workflow`, `pr-description`.
- Use the same plugin name for the folder, `plugin.json` and the `marketplace.json` entry.
- Name a plugin after an area of work, not a single skill, so related skills can join it later.

## plugin.json

```json
{
  "name": "<name>",
  "description": "One sentence on what the plugin is for",
  "author": { "name": "carryMeOhio" }
}
```

Leave out `version` (see [Rules](#rules)).

## marketplace.json entry

```json
{
  "name": "<name>",
  "source": "./plugins/<name>",
  "description": "Same sentence as plugin.json",
  "category": "development"
}
```

## Skills

- Frontmatter needs `name` (same as the folder) and `description`.
- Claude decides when to use a skill from its `description`. Say what it does and when to use it, with the phrases people actually type: "Use when creating a PR or asked to summarize changes for a pull request".
- One skill, one job. Split a skill that does two unrelated things.
- Keep instructions short and concrete. Give an example of the output you want rather than adjectives.
- Put long reference material in separate files next to `SKILL.md` and link to them, so it loads only when needed.

## README

Each plugin's `README.md` lists its skills and commands, in a table like [git-workflow's](../plugins/git-workflow/README.md), and says when Claude uses them on its own.

## Rules

- **No `version`** in `plugin.json` or `marketplace.json`. The commit identifies the version, so merged changes reach users. With a fixed `version`, users get nothing until someone raises it.
- **Renaming or removing a plugin** needs a `renames` entry in `marketplace.json`: `"old-name": "new-name"`, or `"old-name": null` if it is gone. Never delete old entries; users who installed the old name depend on them.
- **No `CLAUDE.md` inside a plugin, and no Git LFS.** Claude Code loads neither.
- **No secrets** and nothing that only works on your machine (absolute paths, personal config). See [SECURITY.md](SECURITY.md).
- **Hooks, MCP servers and scripts** need extra review; see [SECURITY.md](SECURITY.md#reviewing-plugins).

## Test locally

```bash
claude plugin validate .
claude plugin validate ./plugins/<name>
claude --plugin-dir ./plugins/<name>
```

In the session, run each command, and ask for things that should and shouldn't trigger each skill.
