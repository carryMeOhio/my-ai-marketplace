import '../styles.css';
import { CODES, copyState, html, itemUrl, loadIndex, longDate, mountHeader, render, showError, type Change, type Index } from '../lib';

type Show = 'All' | 'New' | 'Updated';

async function main() {
  mountHeader('news');
  const root = document.querySelector('[data-news]')!;
  let idx: Index;
  try {
    idx = await loadIndex();
  } catch (e) {
    showError(root, e);
    return;
  }

  const known = new Set(idx.items.map((i) => i.id));
  const updateCmd = `/plugin marketplace update ${idx.marketplace}`;
  let show: Show = 'All';
  const copied = copyState(() => draw());

  function draw() {
    const days = new Map<string, Change[]>();
    for (const c of idx.changes) {
      if (show !== 'All' && c.kind !== show) continue;
      const day = longDate(c.date);
      days.set(day, [...(days.get(day) ?? []), c]);
    }

    render(
      root,
      html`<div class="news-head">
          <h1>What’s new</h1>
          <div class="row">
            <div role="group" aria-label="Show" class="row">
              ${(['All', 'New', 'Updated'] as Show[]).map((f) => html`<button type="button" class="btn" data-show="${f}" aria-pressed="${show === f}">${f}</button>`)}
            </div>
            <a href="feed.xml" class="link-strong" style="padding: 0 8px">RSS feed</a>
          </div>
        </div>

        <section class="update-banner">
          <p><strong>Installed plugins don’t update by themselves.</strong> Auto-update is off by default, so run this to get the changes below.</p>
          <div class="cmd"><code>${updateCmd}</code><button type="button" data-copy>${copied.is('update') ? 'Copied' : 'Copy'}</button></div>
        </section>

        <div class="days">
          ${days.size
            ? [...days].map(
                ([day, items]) => html`<section class="day">
                  <h2>${day}</h2>
                  <ul>
                    ${items.map(
                      (c) => html`<li>
                        <span class="code ${c.type === 'plugin' ? 'plugin' : ''}" aria-hidden="true">${CODES[c.type][0]}</span>
                        <div class="entry">
                          <div>
                            <div class="title">
                              ${known.has(c.id) ? html`<a href="${itemUrl(c.id)}">${c.name}</a>` : html`<strong style="font-size: 19px; font-weight: 900">${c.name}</strong>`}
                              <span class="tag outline ${c.kind === 'New' ? 'filled' : ''}">${c.kind}</span>
                              <span class="muted" style="font-size: 15px">${CODES[c.type][1]} in ${c.plugin}</span>
                            </div>
                            <p>${c.summary}</p>
                          </div>
                          <a href="${idx.repo.url}/commit/${c.sha}" target="_blank" rel="noopener" aria-label="View commit for ${c.name}" class="link-strong">View commit</a>
                        </div>
                      </li>`,
                    )}
                  </ul>
                </section>`,
              )
            : html`<p class="muted">Nothing ${show === 'All' ? '' : show.toLowerCase() + ' '}yet.</p>`}
        </div>`,
    );
  }

  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el) return;
    if (el.dataset.show) {
      show = el.dataset.show as Show;
      draw();
    } else if ('copy' in el.dataset) {
      copied.copy('update', updateCmd);
    }
  });
  draw();
}

main();
