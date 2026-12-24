import '../styles.css';
import { CODES, badges, cart, check, copyState, cross, html, installCommands, itemUrl, loadIndex, mountHeader, pluginInstall, render, settingsSnippet, showError, type Index, type Item, type ItemType } from '../lib';
import { createSearch, queryTerms } from '../search';

const TYPE_CHIPS: [ItemType | 'all', string][] = [
  ['all', 'All'],
  ['plugin', 'Plugins'],
  ['skill', 'Skills'],
  ['agent', 'Agents'],
  ['command', 'Commands'],
  ['hook', 'Hooks'],
  ['mcp', 'MCP servers'],
];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface State {
  q: string;
  type: ItemType | 'all';
  cat: string; // 'All' or category as in the index
  plug: string; // 'All' or plugin name
  out: 'json' | 'cmd';
}

function readUrl(idx: Index): State {
  const p = new URLSearchParams(location.search);
  const type = p.get('type') as ItemType | null;
  const catParam = p.get('category')?.toLowerCase();
  const cat = idx.items.find((i) => i.category.toLowerCase() === catParam)?.category ?? 'All';
  const plug = idx.plugins[p.get('plugin') ?? ''] ? p.get('plugin')! : 'All';
  return { q: p.get('q') ?? '', type: type && type in CODES ? type : 'all', cat, plug, out: 'json' };
}

function viewQuery(s: State): string {
  const p = new URLSearchParams();
  if (s.q.trim()) p.set('q', s.q.trim());
  if (s.type !== 'all') p.set('type', s.type);
  if (s.cat !== 'All') p.set('category', s.cat.toLowerCase());
  if (s.plug !== 'All') p.set('plugin', s.plug);
  const qs = p.toString();
  return qs ? '?' + qs : '';
}

async function main() {
  mountHeader('catalog');
  const root = document.querySelector('[data-catalog]')!;
  let idx: Index;
  try {
    idx = await loadIndex();
  } catch (e) {
    showError(root, e);
    return;
  }

  const search = createSearch(idx.items);
  const s = readUrl(idx);
  const input = document.querySelector<HTMLInputElement>('#q')!;
  const clearBtn = document.querySelector<HTMLButtonElement>('[data-clear]')!;
  const kbd = document.querySelector<HTMLElement>('[data-kbd]')!;
  input.value = s.q;
  const copied = copyState(() => draw());
  const newest = (a: Item, b: Item) => (b.updated ?? '').localeCompare(a.updated ?? '') || a.name.localeCompare(b.name);

  function draw() {
    const hasQ = !!s.q;
    clearBtn.hidden = !hasQ;
    kbd.hidden = hasQ;
    history.replaceState(null, '', location.pathname + viewQuery(s) + location.hash);

    const terms = queryTerms(s.q);
    const ranked = terms.length ? search(s.q) : [...idx.items].sort(newest);
    const base = ranked.filter((d) => (s.cat === 'All' || d.category === s.cat) && (s.plug === 'All' || d.plugin === s.plug));
    const list = base.filter((d) => s.type === 'all' || d.type === s.type);
    const inCart = cart.list().filter((p) => idx.plugins[p]);
    const output = s.out === 'json' ? settingsSnippet(idx, inCart) : installCommands(idx, inCart);
    const q = s.q.trim();
    const issueTitle = 'Request: ' + (q || 'a new skill');
    const cats = ['All', ...new Set(idx.items.map((d) => d.category))];
    const plugs = ['All', ...Object.keys(idx.plugins)];

    render(
      root,
      html`<div class="filters">
          <div role="group" aria-label="Type" class="chips">
            ${TYPE_CHIPS.map(([id, label]) => html`<button type="button" class="btn" data-type="${id}" aria-pressed="${s.type === id}">${label} ${base.filter((d) => id === 'all' || d.type === id).length}</button>`)}
          </div>
          <div class="selects">
            <label>Category <select data-select="cat">${cats.map((c) => html`<option value="${c}" ${c === s.cat ? html`selected` : ''}>${cap(c)}</option>`)}</select></label>
            <label>Plugin <select data-select="plug">${plugs.map((p) => html`<option value="${p}" ${p === s.plug ? html`selected` : ''}>${p}</option>`)}</select></label>
          </div>
        </div>

        <div class="columns">
          <section aria-label="Results" class="results">
            <div class="results-head">
              <p aria-live="polite"><strong>${list.length} ${list.length === 1 ? 'result' : 'results'}</strong> <span class="muted">${terms.length ? 'best match first' : 'newest first'}</span></p>
              <button type="button" class="link-btn" data-copy-link>${copied.is('link') ? 'Link copied' : 'Copy link to this view'}</button>
            </div>

            ${list.map((d) => {
              const added = inCart.includes(d.plugin);
              const [code, typeLabel] = CODES[d.type];
              return html`<article class="card">
                <div class="stub ${d.type === 'plugin' ? 'plugin' : ''}">
                  <span aria-hidden="true" class="hole"></span>
                  <span class="code"><b aria-hidden="true">${code}</b><span>${typeLabel}</span></span>
                </div>
                <div class="card-body">
                  <div class="card-title">
                    <h2><a href="${itemUrl(d.id)}">${d.name}</a></h2>
                    ${d.flag ? html`<span class="tag">${d.flag}</span>` : ''}
                    <span class="where">${d.type === 'plugin' ? cap(d.category) : `in ${d.plugin}, ${cap(d.category)}`}</span>
                  </div>
                  <p>${d.description}</p>
                  <ul aria-label="Quality" class="badges">
                    ${badges(d).map((b) => html`<li>${b.ok ? check : cross}${b.t}</li>`)}
                  </ul>
                </div>
                <div class="card-actions">
                  <button type="button" class="btn ${added ? 'in-cart' : 'dark'}" data-toggle="${d.plugin}" aria-pressed="${added}">${added ? 'In cart' : 'Add ' + d.plugin}</button>
                  <button type="button" class="btn quiet" data-copy-install="${d.id}" aria-label="Copy install command for ${d.plugin}">${copied.is(d.id) ? 'Copied' : 'Copy command'}</button>
                </div>
              </article>`;
            })}

            ${list.length
              ? ''
              : html`<div class="empty">
                  <h2>Nothing in the catalog does that yet</h2>
                  <p>${q ? `No match for “${q}”. Ask for it and a maintainer will see your exact words.` : 'No artifact matches these filters.'}</p>
                  <div class="row">
                    <a class="cta" href="${idx.repo.url}/issues/new?title=${encodeURIComponent(issueTitle)}" target="_blank" rel="noopener">Request this skill</a>
                    <button type="button" class="btn" data-reset>Show everything</button>
                  </div>
                  <div class="note">Opens a GitHub issue titled <strong>${issueTitle}</strong></div>
                </div>`}
          </section>

          <aside id="cart" aria-label="Cart" class="panel-dark cart">
            <h2 tabindex="-1">Cart</h2>
            ${inCart.length
              ? html`<ul>
                    ${inCart.map((p) => {
                      const has = idx.items.filter((d) => d.plugin === p && d.type !== 'plugin').map((d) => d.name);
                      return html`<li><span><strong>${p}</strong><small>${has.join(', ')}</small></span><button type="button" data-toggle="${p}" aria-label="Remove ${p}">Remove</button></li>`;
                    })}
                  </ul>
                  <div role="group" aria-label="Output" class="toggle">
                    <button type="button" data-out="json" aria-pressed="${s.out === 'json'}">Settings file</button>
                    <button type="button" data-out="cmd" aria-pressed="${s.out === 'cmd'}">Commands</button>
                  </div>
                  <p class="soft" style="font-size: 15px">${s.out === 'json' ? 'Merge this into .claude/settings.json so everyone on the project gets the same plugins.' : 'Run these one at a time in Claude Code.'}</p>
                  <pre tabindex="0" class="out">${output}</pre>
                  <button type="button" class="copy-big" data-copy-out>${copied.is('out') ? 'Copied' : s.out === 'json' ? 'Copy settings' : 'Copy commands'}</button>`
              : html`<p class="soft">Add plugins to get one settings file for your whole team, or a list of install commands.</p>`}
            <p class="foot">Plugins run with your permissions. Read the source before you install.</p>
          </aside>
        </div>`,
    );
  }

  input.addEventListener('input', () => {
    s.q = input.value;
    draw();
  });
  clearBtn.addEventListener('click', () => {
    s.q = input.value = '';
    draw();
    input.focus();
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !t.closest('input, textarea, select, [contenteditable]')) {
      e.preventDefault();
      input.focus();
    }
  });

  root.addEventListener('change', (e) => {
    const sel = (e.target as HTMLElement).closest<HTMLSelectElement>('[data-select]');
    if (!sel) return;
    if (sel.dataset.select === 'cat') s.cat = sel.value;
    else s.plug = sel.value;
    draw();
  });

  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el) return;
    const d = el.dataset;
    if (d.type) {
      s.type = d.type as State['type'];
    } else if (d.toggle) {
      cart.toggle(d.toggle);
      return; // cart listener redraws
    } else if (d.out) {
      s.out = d.out as State['out'];
    } else if ('reset' in d) {
      Object.assign(s, { q: '', type: 'all', cat: 'All', plug: 'All' });
      input.value = '';
      input.focus();
    } else if ('copyLink' in d) {
      copied.copy('link', location.origin + location.pathname + viewQuery(s));
      return;
    } else if (d.copyInstall) {
      const it = idx.items.find((i) => i.id === d.copyInstall);
      if (it) copied.copy(it.id, pluginInstall(idx, it.plugin));
      return;
    } else if ('copyOut' in d) {
      const list = cart.list().filter((p) => idx.plugins[p]);
      copied.copy('out', s.out === 'json' ? settingsSnippet(idx, list) : installCommands(idx, list));
      return;
    } else return;
    draw();
  });

  cart.onChange(() => {
    // Removing the last copy of a button (cart row) drops focus; send it to the cart heading.
    const wasInCart = !!(document.activeElement as HTMLElement | null)?.closest('#cart [data-toggle]');
    draw();
    if (wasInCart && !root.contains(document.activeElement)) root.querySelector<HTMLElement>('#cart h2')?.focus();
  });

  draw();
  if (location.hash === '#cart') document.getElementById('cart')?.scrollIntoView();
}

main();
