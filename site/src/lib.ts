// Shared data types, HTML helpers, header, cart and clipboard for every page.

export type ItemType = 'plugin' | 'skill' | 'agent' | 'command' | 'hook' | 'mcp';

export interface Item {
  id: string;
  type: ItemType;
  name: string;
  plugin: string;
  category: string;
  description: string;
  body: string;
  source: string;
  path: string;
  updated: string | null;
  sha: string | null;
  author: string | null;
  readme: boolean;
  /** README.md shown on the detail page: the plugin's own, or one inside a skill folder. */
  readmeDoc?: { path: string; text: string } | null;
  flag: 'New' | 'Updated' | null;
}

export interface Change {
  date: string;
  sha: string;
  kind: 'New' | 'Updated';
  id: string;
  type: ItemType;
  name: string;
  plugin: string;
  summary: string;
}

export interface Index {
  generatedAt: string;
  marketplace: string;
  repo: { slug: string; url: string; pagesUrl: string };
  plugins: Record<string, { category: string; readme: boolean; files: string[]; path: string }>;
  items: Item[];
  changes: Change[];
}

export const CODES: Record<ItemType, [string, string]> = {
  plugin: ['PLG', 'Plugin'],
  skill: ['SKL', 'Skill'],
  agent: ['AGT', 'Agent'],
  command: ['CMD', 'Command'],
  hook: ['HKS', 'Hook'],
  mcp: ['MCP', 'Server'],
};

// ---------- HTML ----------

const RAW = Symbol('raw');
type Raw = { [RAW]: string };
type Value = string | number | boolean | null | undefined | Raw | Value[];

export const raw = (s: string): Raw => ({ [RAW]: s });

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function show(v: Value): string {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(show).join('');
  if (typeof v === 'object' && RAW in v) return v[RAW];
  return esc(v);
}

/** Tagged template that escapes every interpolation unless wrapped with raw() or another html``. */
export function html(strings: TemplateStringsArray, ...values: Value[]): Raw {
  let out = strings[0];
  values.forEach((v, i) => (out += show(v) + strings[i + 1]));
  return raw(out);
}

/** Replace el's content. Focus stays on the matching control (same tag and data-* attributes) if one survives. */
export function render(el: Element, content: Raw) {
  const active = document.activeElement as HTMLElement | null;
  let selector = '';
  if (active && active !== el && el.contains(active)) {
    const data = [...active.attributes].filter((a) => a.name.startsWith('data-'));
    if (data.length) selector = active.tagName.toLowerCase() + data.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
    const inCart = active.closest('#cart');
    if (selector && inCart) selector = '#cart ' + selector;
  }
  el.innerHTML = content[RAW];
  if (selector) el.querySelector<HTMLElement>(selector)?.focus();
}

export const check = html`<svg aria-hidden="true" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M1.5 7L5 10.5L11.5 2.5"></path></svg>`;
export const cross = html`<svg aria-hidden="true" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="#B3400A" stroke-width="2.4"><path d="M2 2L11 11M11 2L2 11"></path></svg>`;

// ---------- Formatting ----------

export const shortDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'unknown');
export const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const itemUrl = (id: string) => 'item.html?id=' + encodeURIComponent(id);

export function badges(it: Item): { ok: boolean; t: string }[] {
  return [
    { ok: true, t: 'Passes validation' },
    { ok: it.readme, t: it.readme ? 'README' : 'No README' },
    { ok: true, t: `Description ${it.description.length} chars` },
    { ok: true, t: 'Updated ' + shortDate(it.updated) },
  ];
}

// ---------- Data ----------

export async function loadIndex(): Promise<Index> {
  const res = await fetch('data/index.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Couldn't load the catalog (HTTP ${res.status}).`);
  return res.json();
}

export const marketplaceAdd = (idx: Index) => `/plugin marketplace add ${idx.repo.slug}`;
export const pluginInstall = (idx: Index, plugin: string) => `/plugin install ${plugin}@${idx.marketplace}`;

// ---------- Cart (per browser, shared across pages) ----------

const CART_KEY = 'carrymeohio.cart';
type Listener = () => void;
const listeners: Listener[] = [];

export const cart = {
  get(): string[] {
    try {
      const v = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]');
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },
  set(list: string[]) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(list));
    } catch {}
    memory = list;
    listeners.forEach((f) => f());
  },
  toggle(plugin: string) {
    const list = cart.list();
    cart.set(list.includes(plugin) ? list.filter((p) => p !== plugin) : [...list, plugin]);
  },
  list(): string[] {
    return memory ?? (memory = cart.get());
  },
  onChange(f: Listener) {
    listeners.push(f);
  },
};
let memory: string[] | null = null;
window.addEventListener('storage', (e) => {
  if (e.key === CART_KEY) {
    memory = null;
    listeners.forEach((f) => f());
  }
});

export function settingsSnippet(idx: Index, plugins: string[]): string {
  return JSON.stringify(
    {
      extraKnownMarketplaces: { [idx.marketplace]: { source: { source: 'github', repo: idx.repo.slug } } },
      enabledPlugins: Object.fromEntries(plugins.map((p) => [`${p}@${idx.marketplace}`, true])),
    },
    null,
    2,
  );
}

export const installCommands = (idx: Index, plugins: string[]) => [marketplaceAdd(idx), ...plugins.map((p) => pluginInstall(idx, p))].join('\n');

// ---------- Clipboard ----------

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const a = document.createElement('textarea');
    a.value = text;
    a.setAttribute('readonly', '');
    a.style.position = 'fixed';
    a.style.opacity = '0';
    document.body.appendChild(a);
    a.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    a.remove();
    return ok;
  }
}

/** Remembers which button was just copied, for the "Copied" label, and re-renders. */
export function copyState(rerender: () => void) {
  let id = '';
  let timer: number | undefined;
  return {
    is: (key: string) => id === key,
    async copy(key: string, text: string) {
      if (!(await copyText(text))) return;
      id = key;
      clearTimeout(timer);
      rerender();
      timer = window.setTimeout(() => {
        id = '';
        rerender();
      }, 1800);
    },
  };
}

// ---------- Header ----------

export function mountHeader(current: 'catalog' | 'news' | null) {
  const el = document.querySelector('[data-header]');
  if (!el) return;
  const draw = () =>
    render(
      el,
      html`<div class="wrap">
        <a class="brand" href="./"><svg aria-hidden="true" width="30" height="20" viewBox="0 0 30 20"><path d="M8 0H28a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H8L0 13V7Z" fill="#FFC61A"></path><circle cx="8" cy="10" r="2.6" fill="#14181B"></circle></svg>carrymeohio</a>
        <nav aria-label="Site" class="site-nav">
          <a href="./" ${raw(current === 'catalog' ? 'aria-current="page"' : '')}>Catalog</a>
          <a href="whats-new.html" ${raw(current === 'news' ? 'aria-current="page"' : '')}>What’s new</a>
          <a href="./#cart">Cart (${cart.list().length})</a>
        </nav>
      </div>`,
    );
  draw();
  cart.onChange(draw);
}

export function showError(el: Element, e: unknown) {
  render(el, html`<div class="wrap error" role="alert">${e instanceof Error ? e.message : String(e)}</div>`);
}
