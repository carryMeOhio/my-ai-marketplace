# git-workflow

Skills for everyday Git and pull request work.

## Install

```bash
claude plugin marketplace add carryMeOhio/my-ai-marketplace   # once
claude plugin install git-workflow@carrymeohio
```

It has no dependencies.

## Skills

| Skill | Command | What it does |
| :- | :- | :- |
| `pr-description` | `/git-workflow:pr-description` | Writes a brief pull request description from your changes |

Claude also uses the skill on its own when you ask it to create or describe a pull request.

## Limits

- The description is brief and plain (no emojis). It summarizes the changes; it doesn't review them. Use `/code-review` for that.

## Maintenance

Edit [`skills/pr-description/SKILL.md`](skills/pr-description/SKILL.md), test it with `claude --plugin-dir ./plugins/git-workflow`, and ask for things that should and shouldn't trigger it. Record changes in [CHANGELOG.md](CHANGELOG.md) and bump `version` with `node scripts/bump-version.mjs git-workflow patch --note "…"`.
