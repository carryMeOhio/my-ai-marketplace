# Marketplace site

A static catalog of the `carrymeohio` marketplace, hosted on GitHub Pages. It lists every plugin, skill, agent, command, hook and MCP server, with keyword search, filters, install commands, a cart that builds a `.claude/settings.json` snippet, and a "What's new" page with an Atom feed.

Everything for the site lives in this directory. It reads the marketplace (`../.claude-plugin/` and `../plugins/`) but never changes it.

## How it works

1. `scripts/build-index.mjs` reads `marketplace.json`, each plugin's `plugin.json`, `skills/*/SKILL.md`, `agents/*.md`, `commands/*.md`, `hooks/hooks.json` and `.mcp.json`, plus git history. It writes `public/data/index.json` and `public/feed.xml`. It fails on malformed frontmatter or JSON, or a missing `description`.
2. Vite builds three static pages: `index.html` (catalog), `item.html?id=…` (detail) and `whats-new.html`. `base: './'` keeps every URL relative, so the build works under `https://<owner>.github.io/<repo>/` with no server rewrites.
3. Search runs in the browser with [MiniSearch](https://lucaong.github.io/minisearch/). Filler words ("I need a skill for…") are dropped, and matching allows prefixes and typos. A match in the name counts most, then the description, then the body.

## Local development

Needs Node 24.

```bash
cd site
npm install
npm run dev       # index + dev server
npm test          # indexer and search tests
npm run build     # index + type-check + build to dist/
npm run preview   # serve dist/
```

## Deploying

[`.github/workflows/pages.yml`](../.github/workflows/pages.yml) builds and deploys the site after the **Validate** workflow passes on `main`, so it updates with every merge. Pull requests that touch `site/`, `plugins/` or `.claude-plugin/` run the tests and build without deploying.

One-time setup: in the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. The site is public, even though the repository is private (except on GitHub Enterprise Cloud). This was agreed in the site proposal.

To deploy by hand, run the **Site** workflow from the Actions tab on `main`.
