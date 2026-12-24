import DOMPurify from 'dompurify';
import { marked } from 'marked';
import '../styles.css';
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

function related(idx: Index, it: Item): { item: Item; why: string }[] {
  const out: { item: Item; why: string }[] = [];
  const add = (item: Item | undefined, why: string) => {
    if (item && item.id !== it.id && !out.some((o) => o.item.id === item.id)) out.push({ item, why });
  };
  if (it.type !== 'plugin') add(idx.items.find((i) => i.type === 'plugin' && i.plugin === it.plugin), 'The plugin this is in');
  idx.items.filter((i) => i.plugin === it.plugin).forEach((i) => add(i, it.type === 'plugin' ? 'In this plugin' : 'Same plugin'));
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
  const hasDoc = !!it.source && /\.md$/.test(it.path);
  const rendered = hasDoc ? DOMPurify.sanitize(marked.parse(it.body, { async: false }) as string) : '';
  const steps: [string, string][] = [
    ['Add the marketplace once', marketplaceAdd(idx)],
    ['Install the plugin', pluginInstall(idx, it.plugin)],
  ];
  let view: 'read' | 'raw' = hasDoc ? 'read' : 'raw';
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
          ${it!.source
            ? html`<article class="doc">
                <div class="doc-head">
                  <strong>${fileName(it!.path)}</strong>
                  ${hasDoc
                    ? html`<div role="group" aria-label="View" class="tabs">
                        <button type="button" data-view="read" aria-pressed="${view === 'read'}">Rendered</button>
                        <button type="button" data-view="raw" aria-pressed="${view === 'raw'}">Source</button>
                      </div>`
                    : ''}
                </div>
                ${view === 'read' ? html`<div class="prose">${raw(rendered)}</div>` : html`<pre tabindex="0" class="raw">${it!.source}</pre>`}
              </article>`
            : html`<article class="doc"><div class="prose"><h2>${it!.name}</h2><p>${it!.description}</p><p>Contains: ${idx.items.filter((i) => i.plugin === it!.plugin && i.type !== 'plugin').map((i) => i.name).join(', ') || 'nothing yet'}.</p></div></article>`}

          <aside aria-label="Install and files" class="side">
            <section class="panel-dark">
              <h2>Install</h2>
              <p class="soft">${it!.type === 'plugin' ? html`Install the <strong style="color: #fff">${it!.plugin}</strong> plugin.` : html`This ${typeLabel.toLowerCase()} comes with the <strong style="color: #fff">${it!.plugin}</strong> plugin.`}</p>
              ${steps.map(([label, cmd], i) => html`<div class="step"><span>${label}</span><div class="cmd"><code>${cmd}</code><button type="button" data-copy="${i}" aria-label="Copy: ${label}">${copied.is(String(i)) ? 'Copied' : 'Copy'}</button></div></div>`)}
              <button type="button" class="outline-light" data-cart aria-pressed="${inCart}">${inCart ? `In cart. Remove ${it!.plugin}` : `Add ${it!.plugin} to cart`}</button>
              <p class="foot">Plugins run with your permissions. Read the source before you install.</p>
            </section>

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
