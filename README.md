# my-ai-marketplace

A public [Claude Code plugin marketplace](https://code.claude.com/docs/en/plugins/create-marketplace) of plugins shared by carryMeOhio and team.

## Plugins

| Plugin | What it does |
| :- | :- |
| [`git-workflow`](plugins/git-workflow/README.md) | Skills for everyday Git and pull request work |

Browse and search everything in the [catalog site](https://carrymeohio.github.io/my-ai-marketplace/). It rebuilds after every merge to `main`, so new plugins appear there automatically. Its source is in [`site/`](site/README.md).

## Install

The repository is public, so no GitHub access setup is needed. In a Claude Code session, run:

```
/plugin marketplace add carryMeOhio/my-ai-marketplace
/plugin install git-workflow@carrymeohio
```

The repository is called `my-ai-marketplace`, but the marketplace name used after `@` is `carrymeohio`.

## Get updates

Auto-update is off by default. To turn it on, open `/plugin`, go to **Marketplaces**, select `carrymeohio` and enable auto-update.

To update by hand, run in your shell:

```bash
claude plugin marketplace update carrymeohio
claude plugin update git-workflow@carrymeohio
```

Then run `/reload-plugins` or start a new session. If you still see an old copy, uninstall the plugin and install it again.

## Contributing

All changes go through a pull request; nothing is pushed to `main` directly, because every merge reaches users. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

- [Plugin guidelines](docs/PLUGIN-GUIDELINES.md): layout, naming, skills, and the rules on `version` and `renames`
- [Releases](docs/RELEASES.md): how releases, tags and rollback work
- [Security](docs/SECURITY.md): secrets, reviewing plugins, reporting problems
