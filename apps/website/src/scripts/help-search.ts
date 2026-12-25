// Help center search in the browser: the language's index (title,
// description, category, headings, text) is fetched once and matched by word,
// prefix or stem (help-match.ts). Turkish letters are folded, so "sablon" finds
// "şablon" and "isik" finds "Işık". Also the screenshot zoom.
import { fold, search, stem, terms, type Item } from './help-match';

const cache = new Map<string, Promise<Item[]>>();
const load = (url: string) => {
  if (!cache.has(url)) cache.set(url, fetch(url).then((r) => (r.ok ? r.json() : [])).catch(() => []));
  return cache.get(url)!;
};

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Marks the query words in a text (folded comparison, original letters). */
function mark(text: string, words: string[]): string {
  const f = fold(text);
  const hits: [number, number][] = [];
  for (const w of words) {
    // The word itself, else the words that share its stem.
    for (const part of [w, stem(w)]) {
      const before = hits.length;
      let i = 0;
      while ((i = f.indexOf(part, i)) !== -1) { if (i === 0 || !/[a-z0-9]/.test(f[i - 1])) hits.push([i, i + part.length]); i += part.length; }
      if (hits.length > before) break;
    }
  }
  hits.sort((a, b) => a[0] - b[0]);
  let out = ''; let at = 0;
  for (const [s, e] of hits) { if (s < at) continue; out += escapeHtml(text.slice(at, s)) + '<mark>' + escapeHtml(text.slice(s, e)) + '</mark>'; at = e; }
  return out + escapeHtml(text.slice(at));
}

function snippet(item: Item, words: string[]): string {
  const src = item.d + ' ' + item.b;
  const f = fold(src);
  let at = -1;
  for (const w of words) {
    const whole = f.indexOf(w);
    const i = whole !== -1 ? whole : f.indexOf(stem(w));
    if (i !== -1 && (at === -1 || i < at)) at = i;
  }
  if (at < 120) return src.slice(0, 150) + (src.length > 150 ? '…' : '');
  const start = src.lastIndexOf(' ', at - 40) + 1;
  return '…' + src.slice(start, start + 150) + '…';
}

for (const box of document.querySelectorAll<HTMLElement>('[data-help-search]')) {
  const input = box.querySelector('input')!;
  const list = box.querySelector<HTMLUListElement>('.hs-list')!;
  const live = box.querySelector<HTMLElement>('.hs-live')!;
  const url = box.dataset.index!;
  let active = -1;

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; input.removeAttribute('aria-activedescendant'); };
  const setActive = (i: number) => {
    const items = [...list.querySelectorAll<HTMLElement>('[role=option]')];
    if (!items.length) return;
    active = (i + items.length) % items.length;
    items.forEach((el, k) => el.setAttribute('aria-selected', String(k === active)));
    input.setAttribute('aria-activedescendant', items[active].id);
    items[active].scrollIntoView({ block: 'nearest' });
  };

  const run = async () => {
    const q = input.value;
    const words = terms(q);
    if (!words.length) { close(); live.textContent = ''; return; }
    const results = search(await load(url), q).slice(0, 8);
    if (input.value !== q) return;
    list.replaceChildren(...(results.length
      ? results.map((r, i) => {
        const li = document.createElement('li');
        li.setAttribute('role', 'option'); li.id = `${input.id}-o${i}`; li.setAttribute('aria-selected', 'false');
        const a = document.createElement('a');
        a.setAttribute('href', r.u);
        a.innerHTML = `<span class="hs-c">${escapeHtml(r.c)}</span><strong>${mark(r.t, words)}</strong><span class="hs-s">${mark(snippet(r, words), words)}</span>`;
        li.append(a);
        return li;
      })
      : [Object.assign(document.createElement('li'), { className: 'hs-none', textContent: box.dataset.empty ?? '' })]));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    active = -1;
    live.textContent = String(results.length);
  };

  let timer = 0;
  input.addEventListener('focus', () => { void load(url); if (input.value) void run(); });
  input.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(run, 80); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') {
      const a = list.querySelectorAll<HTMLAnchorElement>('[role=option] a')[Math.max(active, 0)];
      if (a && !list.hidden) { e.preventDefault(); location.href = a.href; }
    } else if (e.key === 'Escape') { close(); }
  });
  document.addEventListener('click', (e) => { if (!box.contains(e.target as Node)) close(); });
  // ?q=… opens the hub with a search (SearchAction).
  const q = new URLSearchParams(location.search).get('q');
  if (q && box.classList.contains('big')) { input.value = q; void run(); }
}

// "/" focuses the first search box.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement;
  if (t.closest('input, textarea, select, [contenteditable]')) return;
  const input = document.querySelector<HTMLInputElement>('[data-help-search] input');
  if (input) { e.preventDefault(); input.focus(); }
});

// The list of all articles stands below the text on small screens, closed; beside it on wide ones it is always open.
const nav = document.querySelector<HTMLDetailsElement>('.help-nav');
if (nav) {
  const narrow = matchMedia('(max-width: 980px)');
  const sync = () => { nav.open = !narrow.matches; };
  sync();
  narrow.addEventListener('change', sync);
}

// Screenshot zoom: the large image in a dialog.
const dlg = document.querySelector<HTMLDialogElement>('dialog.shot-dlg');
if (dlg) {
  const img = dlg.querySelector('img')!;
  for (const b of document.querySelectorAll<HTMLButtonElement>('.shot-zoom')) {
    b.addEventListener('click', () => {
      const i = b.querySelector('img')!;
      img.src = b.dataset.zoom!; img.alt = i.alt; img.width = i.width; img.height = i.height;
      dlg.showModal();
    });
  }
  dlg.addEventListener('click', () => dlg.close());
}

// "Was this helpful?"
for (const f of document.querySelectorAll<HTMLElement>('[data-helpful]')) {
  for (const b of f.querySelectorAll<HTMLButtonElement>('button[data-v]')) {
    b.addEventListener('click', () => {
      f.dataset.answered = b.dataset.v!;
      const w = window as unknown as { gtag?: (...a: unknown[]) => void };
      w.gtag?.('event', 'help_feedback', { value: b.dataset.v === 'yes' ? 1 : 0, page_path: location.pathname });
    });
  }
}
