# Security

## What's at stake

- **Everyone who adds the marketplace gets a full copy of the repository**, history included. Anything ever committed is effectively shared with all of them.
- **Plugins run with each user's Claude Code permissions.** A skill steers what Claude does; a hook or MCP server runs code on the user's machine. A bad plugin change can read files, run commands or send data on behalf of every user.
- **Changes reach users as soon as a version bump is merged** (see [RELEASES.md](RELEASES.md)). Review is the only gate.

## Secrets

Never commit secrets: API keys, tokens, passwords, private URLs, customer data, or personal config. Plugins that need credentials must read them from the user's environment and say so in their README.

If a secret is committed, even on a branch that was never merged:

1. **Rotate or revoke it first.** Assume it's compromised: clones and forks already have it, so rewriting history doesn't make it safe.
2. Remove it in a normal pull request.
3. Tell the repository owner what leaked and when.

## Reviewing plugins

Reviewers check every pull request for:

- **Hooks, MCP servers, scripts and commands**: what runs, when, and with what input. Look for downloads (`curl | sh`), `eval`, unquoted variables, and anything that sends data to a network address.
- **Plugin hooks run on every tool call** in every session where the plugin is enabled, not just for the plugin's own agents. Check that an agent-specific hook exits early for every other `agent_type`, and that it fails safe (blocks its own agent, never others) when a tool such as `jq` is missing. The plugin's `guards.test.sh` must cover both.
- **Instructions in skills** that tell Claude to skip confirmations, widen permissions, disable checks, or send content elsewhere.
- **External URLs and dependencies**: needed, trustworthy, and pinned. Pin GitHub Actions and downloaded tools to a commit SHA, as [validate.yml](../.github/workflows/validate.yml) does.
- **Permissions**: CI workflows keep `permissions: contents: read` unless a job needs more, and say why.

If you can't tell what a change does, don't approve it.

## Reporting a problem

Don't open a public issue or pull request that describes a vulnerability. Contact the repository owner, carryMeOhio, privately on GitHub or through the team's usual direct channel, with:

- what's affected (plugin, file, commit),
- how it can be triggered,
- what you've already done (for example, rotated a key).

If a merged change is actively harmful, roll it back right away with [`scripts/rollback.sh`](../scripts/rollback.sh) (see [RELEASES.md](RELEASES.md#rollback)) and report it afterwards.
