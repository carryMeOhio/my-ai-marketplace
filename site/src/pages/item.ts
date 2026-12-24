import DOMPurify from 'dompurify';
import { marked } from 'marked';
import '../styles.css';
import { resolveRepoLink } from '../links';
import { CODES, badges, cart, check, copyState, html, itemUrl, loadIndex, marketplaceAdd, mountHeader, pluginInstall, raw, render, showError, type Index, type Item } from '../lib';

const fileName = (path: string) => path.split('/').pop() ?? path;

/** Plugin file tree as indented rows, with the item's own file highlighted. */
function tree(idx: Index, it: Item) {
  const meta = idx.plugins[it.plugin];
  const own = it.type === 'plugin' ? '' : it.path.slice(meta.path.length + 1);
  const rows: { text: string; depth: number; mark: boolean }[] = [{ text: it.plugin + '/', depth: 0, mark: false }];
  const opened = new Set<string>();
  for (const f of meta.files) {
    const parts = f.split('/');
    // A dot-folder holding one file reads better on one line: .claude-plugin/plugin.json
    const flat = parts.length === 2 && parts[0].startsWith('.');
    if (!flat) {
      for (let i = 0; i < parts.length - 1; i++) {
        const dir = parts.slice(0, i + 1).join('/');
        if (opened.has(dir)) continue;
        opened.add(dir);
        rows.push({ text: parts[i] + '/', depth: i + 1, mark: false });
      }
    }
    rows.push({ text: flat ? f : parts[parts.length - 1], depth: flat ? 1 : parts.length, mark: f === own });
  }
  return rows;
}

/** A file the page can show: rendered Markdown with a raw-source toggle, or raw text only. */
interface Doc {
  path: string;
  markdown: string | null; // what gets rendered; null for non-Markdown files
  source: string; // what the Source tab shows
}

/** Files to show for an item, main file first: a plugin's README; a skill's SKILL.md then its README. */
function docsFor(it: Item): Doc[] {
  const docs: Doc[] = [];
  if (it.source) docs.push({ path: it.path, markdown: /\.md$/.test(it.path) ? it.body : null, source: it.source });
  if (it.readmeDoc) docs.push({ path: it.readmeDoc.path, markdown: it.readmeDoc.text, source: it.readmeDoc.text });
  return docs;
}

/** Render a repo Markdown file safely, pointing its relative links at catalog pages or GitHub. */
function renderMarkdown(idx: Index, doc: Doc): string {
  const tpl = document.createElement('template');
  tpl.innerHTML = DOMPurify.sanitize(marked.parse(doc.markdown ?? '', { async: false }) as string);
  // Repo paths that have their own catalog page: item files, plugin folders and their READMEs.
  const pages = new Map<string, Item>();
  for (const i of idx.items) {
    if (!pages.has(i.path)) pages.set(i.path, i);
    if (i.readmeDoc && !pages.has(i.readmeDoc.path)) pages.set(i.readmeDoc.path, i);
  }
  for (const a of tpl.content.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = a.getAttribute('href')!;
    const target = resolveRepoLink(href, doc.path);
    const page = target && pages.get(target.path);
    if (page) {
      a.href = itemUrl(page.id);
      continue;
    }
    if (target) a.href = `${idx.repo.url}/blob/main/${target.path}${target.hash}`;
    if (target || /^https?:/i.test(href)) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
  }
  for (const img of tpl.content.querySelectorAll<HTMLImageElement>('img[src]')) {
    const target = resolveRepoLink(img.getAttribute('src')!, doc.path);
    if (target) img.src = `https://raw.githubusercontent.com/${idx.repo.slug}/main/${target.path}`;
  }
  return tpl.innerHTML;
}

function related(idx: Index, it: Item): { item: Item; why: string }[] {
  const out: { item: Item; why: string }[] = [];
  const add = (item: Item | undefined, why: string) => {
    if (item && item.id !== it.id && !out.some((o) => o.item.id === item.id)) out.push({ item, why });
  };
  if (it.type !== 'plugin') add(idx.items.find((i) => i.type === 'plugin' && i.plugin === it.plugin), 'The plugin this is in');
  if (it.type !== 'plugin') idx.items.filter((i) => i.plugin === it.plugin).forEach((i) => add(i, 'Same plugin'));
  idx.items.filter((i) => i.category === it.category && i.plugin !== it.plugin).forEach((i) => add(i, 'Same category'));
  return out.slice(0, 3);
}

async function main() {
  mountHeader(null);
  const root = document.querySelector('[data-item]')!;
  let idx: Index;
  try {
    idx = await loadIndex();
  } catch (e) {
    showError(root, e);
    return;
  }
  const id = new URLSearchParams(location.search).get('id');
  const it = idx.items.find((i) => i.id === id);
  if (!it) {
    render(root, html`<div class="error"><h1 style="font-size: 40px; font-weight: 900">Not in the catalog</h1><p>Nothing matches “${id ?? ''}”. It may have been renamed or removed. <a href="./">Back to the catalog</a></p></div>`);
    return;
  }

  document.title = `${it.name} · carrymeohio`;
  const [code, typeLabel] = CODES[it.type];
  const docs = docsFor(it);
  const renderedCache = new Map<number, string>();
  const rendered = (i: number) => renderedCache.get(i) ?? renderedCache.set(i, renderMarkdown(idx, docs[i])).get(i)!;
  const contents = it.type === 'plugin' ? idx.items.filter((i) => i.plugin === it.plugin && i.type !== 'plugin') : [];
  const steps: [string, string][] = [
    ['Add the marketplace once', marketplaceAdd(idx)],
    ['Install the plugin', pluginInstall(idx, it.plugin)],
  ];
  let docIndex = 0;
  let view: 'read' | 'raw' = 'read';
  const copied = copyState(() => draw());
  // Return to the exact catalog view (query and filters) the user came from.
  const ref = document.referrer ? new URL(document.referrer) : null;
  const backHref = ref && ref.origin === location.origin && !/\/(item|whats-new)\.html$/.test(ref.pathname) ? ref.pathname + ref.search : './';
  const sourceUrl = `${idx.repo.url}/${it.type === 'plugin' ? 'tree' : 'blob'}/main/${it.path}`;

  function draw() {
    const inCart = cart.list().includes(it!.plugin);
    render(
      root,
      html`<a href="${backHref}" class="link-strong" style="align-self: flex-start">Back to results</a>

        <section class="ticket">
          <div class="stub">
            <span aria-hidden="true" class="hole"></span>
            <span class="code"><b aria-hidden="true">${code}</b><span>${typeLabel}</span></span>
          </div>
          <div class="ticket-body">
            <h1>${it!.name}</h1>
            <p>${it!.description}</p>
            <ul aria-label="Quality" class="badges">${badges(it!).map((b) => html`<li>${b.ok ? check : ''}${b.t}</li>`)}</ul>
          </div>
        </section>

        <div class="detail-cols">
          ${docs.length
            ? (() => {
                const doc = docs[docIndex];
                const showRaw = view === 'raw' || doc.markdown === null;
                return html`<article class="doc">
                  <div class="doc-head">
                    ${docs.length > 1
                      ? html`<div role="group" aria-label="File" class="tabs">
                          ${docs.map((d, i) => html`<button type="button" data-doc="${i}" aria-pressed="${i === docIndex}"><code>${fileName(d.path)}</code></button>`)}
                        </div>`
                      : html`<strong>${fileName(doc.path)}</strong>`}
                    ${doc.markdown !== null
                      ? html`<div role="group" aria-label="View" class="tabs">
                          <button type="button" data-view="read" aria-pressed="${!showRaw}">Rendered</button>
                          <button type="button" data-view="raw" aria-pressed="${showRaw}">Source</button>
                        </div>`
                      : ''}
                  </div>
                  ${showRaw ? html`<pre tabindex="0" class="raw">${doc.source}</pre>` : html`<div class="prose">${raw(rendered(docIndex))}</div>`}
                </article>`;
              })()
            : html`<article class="doc"><div class="prose"><h2>${it!.name}</h2><p>${it!.description}</p><p class="muted">This plugin has no README yet. Add a README.md to its folder and it shows up here.</p></div></article>`}

          <aside aria-label="Install and files" class="side">
            <section class="panel-dark">
              <h2>Install</h2>
              <p class="soft">${it!.type === 'plugin' ? html`Install the <strong style="color: #fff">${it!.plugin}</strong> plugin.` : html`This ${typeLabel.toLowerCase()} comes with the <strong style="color: #fff">${it!.plugin}</strong> plugin.`}</p>
              ${steps.map(([label, cmd], i) => html`<div class="step"><span>${label}</span><div class="cmd"><code>${cmd}</code><button type="button" data-copy="${i}" aria-label="Copy: ${label}">${copied.is(String(i)) ? 'Copied' : 'Copy'}</button></div></div>`)}
              <button type="button" class="outline-light" data-cart aria-pressed="${inCart}">${inCart ? `In cart. Remove ${it!.plugin}` : `Add ${it!.plugin} to cart`}</button>
              <p class="foot">Plugins run with your permissions. Read the source before you install.</p>
            </section>

            ${contents.length
              ? html`<section class="panel">
                  <h2>In this plugin</h2>
                  <ul class="contents">${contents.map((c) => html`<li><span class="code" aria-hidden="true">${CODES[c.type][0]}</span><a href="${itemUrl(c.id)}">${c.name}</a><span class="muted">${CODES[c.type][1]}</span></li>`)}</ul>
                </section>`
              : ''}

            <section class="panel">
              <h2>Files</h2>
              <ul class="tree">${tree(idx, it!).map((r) => html`<li style="padding-left: ${r.depth * 18}px">${r.mark ? html`<mark>${r.text}</mark>` : r.text}</li>`)}</ul>
              <dl class="facts">
                <dt>Last commit</dt><dd>${it!.updated ? html`${new Date(it!.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, <a href="${idx.repo.url}/commit/${it!.sha ?? ''}" target="_blank" rel="noopener"><code>${(it!.sha ?? '').slice(0, 7)}</code></a>` : 'Not committed yet'}</dd>
                <dt>Author</dt><dd>${it!.author ?? 'Unknown'}</dd>
              </dl>
              <a href="${sourceUrl}" target="_blank" rel="noopener" class="link-strong">View source on GitHub</a>
            </section>
          </aside>
        </div>

        ${related(idx, it!).length
          ? html`<section class="related">
              <h2>Related</h2>
              <div class="related-grid">
                ${related(idx, it!).map(({ item, why }) => html`<a class="mini" href="${itemUrl(item.id)}"><span class="code ${item.type === 'plugin' ? 'plugin' : ''}" aria-hidden="true">${CODES[item.type][0]}</span><span class="text"><strong>${item.name}</strong><small>${`${CODES[item.type][1]} · ${why}`}</small></span></a>`)}
              </div>
            </section>`
          : ''}`,
    );
  }

  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el) return;
    if (el.dataset.view) {
      view = el.dataset.view as typeof view;
      draw();
    } else if (el.dataset.doc) {
      docIndex = Number(el.dataset.doc);
      view = 'read';
      draw();
    } else if (el.dataset.copy) {
      copied.copy(el.dataset.copy, steps[Number(el.dataset.copy)][1]);
    } else if ('cart' in el.dataset) {
      cart.toggle(it!.plugin);
    }
  });
  cart.onChange(draw);
  draw();
}

main();
