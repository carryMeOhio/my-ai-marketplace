# my-ai-marketplace

A private [Claude Code plugin marketplace](https://code.claude.com/docs/en/plugins/create-marketplace) for our team.

## Plugins

| Plugin | What it does |
| :- | :- |
| [`git-workflow`](plugins/git-workflow/README.md) | Skills for everyday Git and pull request work |

Browse and search everything in the [catalog site](https://carrymeohio.github.io/my-ai-marketplace/). It rebuilds after every merge to `main`, so new plugins appear there automatically. Its source is in [`site/`](site/README.md).

## Install

You need to be a collaborator on this repository, and Git must be able to reach GitHub without prompting. Either load a GitHub SSH key in `ssh-agent`, or run:

```bash
gh auth login
gh auth setup-git
```

Then, in a Claude Code session:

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

## Add a plugin

1. Create `plugins/<name>/.claude-plugin/plugin.json` with a `name` and `description`.
2. Put each skill in `plugins/<name>/skills/<skill>/SKILL.md`. The filename must be in capitals.
3. Add an entry to `.claude-plugin/marketplace.json` with the same `name` and `"source": "./plugins/<name>"`.
4. Add a `README.md` for the plugin, and a row to the table above.
5. Validate, then try it in a session:

   ```bash
   claude plugin validate .
   claude plugin validate ./plugins/<name>
   claude --plugin-dir ./plugins/<name>
   ```

## Rules

- **Leave `version` out** of `plugin.json` and `marketplace.json`. The commit then identifies the version, so pushed changes reach users. With a fixed `version`, users get nothing until someone raises it. The validator's warning about this is expected.
- **Don't rename or remove a plugin without a `renames` entry** in `marketplace.json`: `"old-name": "new-name"`, or `"old-name": null` if it is gone. Never delete old entries.
- **Never commit secrets.** Everyone who adds the marketplace gets a copy of the repository.
- **Don't use Git LFS** for plugin files, and don't rely on a `CLAUDE.md` inside a plugin. Claude Code loads neither.
