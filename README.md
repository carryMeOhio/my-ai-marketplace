# my-ai-marketplace

A public [Claude Code plugin marketplace](https://code.claude.com/docs/en/plugins/create-marketplace) of plugins shared by carryMeOhio and team.

## Plugins

| Plugin | Version | What it does |
| :- | :- | :- |
| [`git-workflow`](plugins/git-workflow/README.md) | 1.0.0 | Skills for everyday Git and pull request work |
| [`sdd-engineering`](plugins/sdd-engineering/README.md) | 1.0.0 | Spec-Driven Development pipeline: spec → plan → waves → verified implementation → retro. Installs the three plugins below |
| [`engineering-paved-path`](plugins/engineering-paved-path/README.md) | 1.0.0 | Reusable stack skills: React, Fastify, onion architecture, unit testing, security, TypeScript, Zod, Mermaid |
| [`research-tools`](plugins/research-tools/README.md) | 1.0.0 | Reusable read-only `researcher` agent with evidence-backed reports |
| [`architecture-review`](plugins/architecture-review/README.md) | 1.0.0 | Reusable read-only `architecture-reviewer` agent; depends on `engineering-paved-path` |

Versions and dependencies are listed in [RELEASES.md](docs/RELEASES.md#current-versions), and each plugin has its own `CHANGELOG.md`.

Browse and search everything in the [catalog site](https://carrymeohio.github.io/my-ai-marketplace/). It rebuilds after every merge to `main`, so new plugins appear there automatically. Its source is in [`site/`](site/README.md).

## Install

The repository is public, so no GitHub access setup is needed. In a Claude Code session, run:

```
/plugin marketplace add carryMeOhio/my-ai-marketplace
/plugin install git-workflow@carrymeohio
/plugin install sdd-engineering@carrymeohio
```

Installing a plugin also installs the plugins it depends on.

The repository is called `my-ai-marketplace`, but the marketplace name used after `@` is `carrymeohio`.

## Get updates

Auto-update is off by default. To turn it on, open `/plugin`, go to **Marketplaces**, select `carrymeohio` and enable auto-update.

To update by hand, run in your shell:

```bash
claude plugin marketplace update carrymeohio
claude plugin update git-workflow@carrymeohio
```

Then run `/reload-plugins` or start a new session. If you still see an old copy, uninstall the plugin and install it again.

A plugin updates only when its `version` changes. Check a plugin's `CHANGELOG.md` to see what a new version brings.

## Contributing

All changes go through a pull request; nothing is pushed to `main` directly, because every merge reaches users. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

- [Plugin guidelines](docs/PLUGIN-GUIDELINES.md): layout, naming, skills, agents, hooks, dependencies, and the rules on `version` and `renames`
- [Releases](docs/RELEASES.md): versions, tags, changelogs and rollback
- [Security](docs/SECURITY.md): secrets, reviewing plugins, reporting problems
- [Cost baseline](docs/COST-BASELINE.md): what a run costs and which model each agent uses
