#!/usr/bin/env node
// Link checker of the website (no broken links).
//
//   node scripts/linkcheck.mjs                      check dist/ (run by postbuild)
//   node scripts/linkcheck.mjs --base <url>         crawl a running server
//   node scripts/linkcheck.mjs --serve              start server/server.mjs on dist/ and crawl it
//          [--external] [--strict-external]         … and check external links
//
// dist/ (static, fails the build):
//   - every internal href/src resolves to a page or asset of the build
//   - every #fragment (same page or another page) names an id on that page
//   - hreflang sets are complete and reciprocal: every page of a set lists the
//     same language → URL pairs, itself under its own <html lang>, and an
//     x-default that is one of them; canonical URLs are pages
//   - every indexable page is its own canonical page
//   - no page lives at a retired path, every redirect target is a page
//   - every public path is English: ASCII only, no Turkish route words
//   - the sitemaps list exactly the indexable pages, once each, under their
//     canonical address; every page states the date its text last changed (dateModified), not in
//     the future, and the lastmod is that date
//   - every indexable page is reachable from the home pages by links, and no two share
//     a title or a description
//   - a title is 30 to 60 characters and a description 70 to 160, counted as shown
//
// --base (crawl): starts at / and /en, follows every internal link, and fails
// on any internal answer other than 200, on a missing anchor, and when a
// retired path does not answer 301 to its new address (query kept). With
// --external, links to other sites are requested (HEAD, then GET), at most
// one request per host at a time with a pause between them; a 4xx/5xx
// fails only with --strict-external, otherwise it is a warning (third-party
// sites rate-limit robots and change without notice).
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { redirects } from '../server/redirects.mjs';

const SITE = 'https://messora.tech';
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };

// Characters of a title and a description: shorter says too little in a search
// result, longer is cut off.
const LENGTHS = { title: [30, 60], description: [70, 160] };

// Words of the retired Turkish routes. A built path containing one of them
// as a segment fails the check, so a new Turkish slug cannot slip in.
const TURKISH_WORDS = /(^|[/-])(ozellikler|cozumler|fiyatlar|guvenlik|hakkimizda|iletisim|sss|is-ortakligi|ortakligi|yasal|kvkk-basvuru|basvuru|durum|kaynaklar|nedir|gizlilik|kosullar|kullanim|sozlesme(si)?|politikasi|cerez|aydinlatma|metni|iade|iptal|cayma|teslimat|ifasi|isleyenler|veri|silme|destek|yardim|rehberi?|ucretleri|entegrasyonu|sablon|mesajlari|onay|sureci|toplu|mesaj|gonderme|yasal|cerceve|yapay|zeka|musteri|hizmetleri|egitim|emlak|perakende|saglik|klinikler|turizm|otel|e-ticaret|ekip|gelen|kutusu|kampanyalari|ajanlari|otomasyonlar|olusturucu|analitik|raporlar|farki|uygulamasi|nasil|basvurulur)(?=$|[/-])/;

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

// One pass, so an entity that decodes to '&' is never decoded a second time.
const ENTITIES = { '&amp;': '&', '&#38;': '&', '&quot;': '"', '&#34;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };
const decodeEntities = (s) => s.replace(/&(?:amp|#38|quot|#34|#39|lt|gt);/g, (e) => ENTITIES[e]);

/** ids and anchor names of an HTML page */
function idsOf(html) {
  const ids = new Set();
  for (const m of html.matchAll(/\s(?:id|name)="([^"]+)"/g)) ids.add(decodeEntities(m[1]));
  return ids;
}

/** href/src values of an HTML page, without <link rel=alternate|canonical> (checked separately) */
function linksOf(html) {
  const out = [];
  for (const m of html.matchAll(/<(a|link|script|img|source|form)\b[^>]*?\s(href|src|action|srcset)="([^"]*)"/g)) {
    if (m[2] === 'srcset') { for (const part of m[3].split(',')) out.push(part.trim().split(/\s+/)[0]); continue; }
    out.push(decodeEntities(m[3]));
  }
  return out.filter(Boolean);
}

/** hreflang → path of a page's <link rel="alternate"> tags (null when the href leaves the site). */
function hreflangsOf(html, from) {
  const out = new Map();
  for (const m of html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)) {
    const t = internal(m[2], from);
    out.set(m[1], t && !t.bad ? t.path : null);
  }
  return out;
}

/** true when the page's canonical is itself, false when another page, undefined without one. */
function selfCanonical(html, path) {
  const c = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if (!c) return undefined;
  return internal(c, path)?.path === path;
}

/** Internal path + fragment of a link, or null when it leaves the site. */
function internal(href, from) {
  if (/^(mailto|tel|javascript|data):/i.test(href)) return null;
  let u;
  try { u = new URL(href, SITE + from); } catch { return { bad: true }; }
  if (u.origin !== SITE) return null;
  let path = decodeURIComponent(u.pathname);
  if (path.length > 1) path = path.replace(/\/$/, '');
  return { path, frag: u.hash ? decodeURIComponent(u.hash.slice(1)) : '' };
}

// ── Static check of dist/ ──────────────────────────────────────────────────
export async function checkDist(dist) {
  const files = await walk(dist);
  const assets = new Set(files.map((f) => '/' + relative(dist, f)));
  const pages = new Map(); // path → { html, ids }
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    const rel = '/' + relative(dist, f).replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '');
    const path = rel === '' ? '/' : rel;
    const html = await readFile(f, 'utf8');
    pages.set(path, { html, ids: idsOf(html) });
  }
  const errors = [];
  const err = (msg) => errors.push(msg);

  for (const [path, { html, ids }] of pages) {
    if (/^(\/[a-z]{2})?\/404$/.test(path)) continue;
    // eslint-disable-next-line no-control-regex
    if (/[^\x00-\x7F]/.test(path) || TURKISH_WORDS.test(path)) err(`${path}: public path is not English`);
    if (redirects.has(path)) err(`${path}: a page lives at a retired (redirected) path`);
    for (const href of linksOf(html)) {
      const t = internal(href, path);
      if (!t) continue;
      if (t.bad) { err(`${path}: malformed link ${href}`); continue; }
      if (t.path.startsWith('/api/')) continue;
      const target = t.path === path && href.startsWith('#') ? pages.get(path) : pages.get(t.path);
      if (!target) {
        if (!assets.has(t.path) && !assets.has(t.path + '/index.html')) err(`${path}: broken link ${href}`);
        continue;
      }
      if (t.frag && !target.ids.has(t.frag)) err(`${path}: missing anchor ${href}`);
    }
    // canonical + hreflang
    if (/<meta name="robots" content="noindex/.test(html)) continue;
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    const alts = hreflangsOf(html, path);
    if (canonical) {
      const c = internal(canonical, path);
      if (!c || !pages.has(c.path)) err(`${path}: canonical ${canonical} is not a page`);
      else if (c.path !== path) { err(`${path}: canonical ${canonical} names another page`); continue; }
    }
    if (!alts.size) continue;
    const htmlLang = html.match(/<html lang="([^"]+)"/)?.[1];
    if (alts.get(htmlLang) !== path) err(`${path}: hreflang set does not list the page itself as "${htmlLang}"`);
    if (!alts.has('x-default')) err(`${path}: hreflang set has no x-default`);
    else if (![...alts].some(([l, p]) => l !== 'x-default' && p === alts.get('x-default'))) err(`${path}: x-default is not one of the language versions`);
    const sig = [...alts].sort().map(([l, p]) => `${l}=${p}`).join(' ');
    for (const [l, p] of alts) {
      if (p === null || !pages.has(p)) { err(`${path}: hreflang ${l} is not a page`); continue; }
      if (p === path || l === 'x-default') continue;
      const other = pages.get(p).html;
      if (other.match(/<html lang="([^"]+)"/)?.[1] !== l) err(`${path}: hreflang ${l} → ${p}, but that page is <html lang="${other.match(/<html lang="([^"]+)"/)?.[1]}">`);
      const back = [...hreflangsOf(other, p)].sort().map(([a, b]) => `${a}=${b}`).join(' ');
      if (back !== sig) err(`${path}: hreflang set differs on ${p} (not reciprocal)\n      here:  ${sig}\n      there: ${back}`);
    }
  }
  // People search for "Messora status": its page is indexed in every language, the 404 page in none.
  for (const pre of ['', '/en', '/de', '/fr', '/it', '/es']) {
    const robots = (p) => /<meta name="robots" content="noindex/.test(pages.get(p)?.html ?? '');
    if (!pages.has(`${pre}/status`) || robots(`${pre}/status`)) err(`${pre}/status: must exist and be indexable`);
    if (pages.has(`${pre}/404`) && !robots(`${pre}/404`)) err(`${pre}/404: must be noindex`);
  }
  const indexable = new Set([...pages].filter(([p, { html }]) => !/\/404$/.test(p) && !/<meta name="robots" content="noindex/.test(html) && selfCanonical(html, p) !== false).map(([p]) => p));
  // sitemaps
  const listed = new Set();
  const index = assets.has('/sitemap.xml') ? await readFile(join(dist, 'sitemap.xml'), 'utf8') : '';
  if (!index) err('sitemap.xml is missing');
  // Dates are written in Turkish time, ahead of the build's UTC clock.
  const latest = new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);
  for (const [, loc] of index.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const name = internal(loc, '/')?.path;
    if (!name || !assets.has(name)) { err(`sitemap.xml: ${loc} is not a file of the build`); continue; }
    for (const [, entry] of (await readFile(join(dist, name), 'utf8')).matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const url = entry.match(/<loc>([^<]+)<\/loc>/)?.[1] ?? '';
      const p = internal(url, '/')?.path;
      if (!p || !indexable.has(p)) { err(`${name}: ${url} is not an indexable page`); continue; }
      if (listed.has(p)) err(`${name}: ${url} is listed twice`);
      listed.add(p);
      const { html } = pages.get(p);
      if (html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] !== url) err(`${name}: ${url} is not the canonical address of the page`);
      const mod = entry.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
      if (!mod) err(`${name}: ${url} has no lastmod (the page states no dateModified)`);
      else if (mod > latest || !html.includes(`"dateModified":"${mod}`)) err(`${name}: lastmod ${mod} of ${url} is not a date the page states`);
    }
  }
  for (const p of indexable) if (!listed.has(p)) err(`${p}: indexable page is in no sitemap`);
  // reachable by links, distinct titles and descriptions
  const reached = new Set(['/', '/en', '/de', '/fr', '/it', '/es']);
  for (const p of reached) {
    for (const m of pages.get(p)?.html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g) ?? []) {
      const t = internal(decodeEntities(m[1]), p);
      if (t && !t.bad && pages.has(t.path)) reached.add(t.path);
    }
  }
  const used = new Map();
  for (const p of indexable) {
    if (!reached.has(p)) err(`${p}: indexable page that no link leads to`);
    const { html } = pages.get(p);
    for (const [what, re] of [['title', /<title>([^<]*)<\/title>/], ['description', /<meta name="description" content="([^"]*)"/]]) {
      const v = html.match(re)?.[1]?.trim();
      const key = `${what}:${v}`;
      if (!v) err(`${p}: no ${what}`);
      else if (used.has(key)) err(`${p}: same ${what} as ${used.get(key)}`);
      else used.set(key, p);
      const [min, max] = LENGTHS[what];
      const length = [...decodeEntities(v ?? '')].length;
      if (v && (length < min || length > max)) err(`${p}: ${what} of ${length} characters, not ${min} to ${max}: ${decodeEntities(v)}`);
    }
  }
  for (const [from, to] of redirects) {
    if (!pages.has(to)) err(`redirect ${from} → ${to}: target is not a page`);
  }
  return { errors, pages: pages.size };
}

// ── Crawl of a running server ──────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchNoFollow(url, method = 'GET') {
  return fetch(url, { method, redirect: 'manual', headers: { 'User-Agent': 'messora-linkcheck/1.0', Accept: 'text/html,*/*' }, signal: AbortSignal.timeout(20_000) });
}

export async function crawl(base, { external = false } = {}) {
  base = base.replace(/\/$/, '');
  const errors = [];
  const warnings = [];
  const seen = new Map(); // path → ids|null
  // Ad landing pages are noindex and linked from nowhere on the site.
  const queue = ['/', '/en', '/de', '/fr', '/it', '/es', '/sitemap.xml', '/lp/whatsapp-business-api', '/lp/whatsapp-bulk-messaging', '/lp/whatsapp-chatbot', '/lp/whatsapp-crm'];
  const links = []; // { from, path, frag }
  const ext = new Map(); // url → first page
  while (queue.length) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.set(path, null);
    let res;
    try { res = await fetchNoFollow(base + path); } catch (e) { errors.push(`${path}: ${e.message}`); continue; }
    if (res.status !== 200) { errors.push(`${path}: HTTP ${res.status}${res.headers.get('location') ? ' → ' + res.headers.get('location') : ''}`); continue; }
    if (/noindex/i.test(res.headers.get('x-robots-tag') || '') && !path.startsWith('/lp/')) errors.push(`${path}: X-Robots-Tag noindex`);
    const type = res.headers.get('content-type') || '';
    if (!path.endsWith('.xml') && !type.includes('text/html')) { await res.body?.cancel(); continue; } // an asset: the status is enough
    let body;
    try { body = await res.text(); } catch (e) { errors.push(`${path}: ${e.message}`); continue; }
    if (path.endsWith('.xml')) {
      for (const m of body.matchAll(/<loc>([^<]+)<\/loc>|<xhtml:link[^>]*href="([^"]+)"/g)) {
        const t = internal((m[1] ?? m[2]).trim(), path);
        if (t && !t.bad) { queue.push(t.path); links.push({ from: path, path: t.path, frag: '' }); }
      }
      continue;
    }
    seen.set(path, idsOf(body));
    for (const href of linksOf(body)) {
      const t = internal(href, path);
      if (!t) { if (/^https?:/i.test(href) && !ext.has(href)) ext.set(href, path); continue; }
      if (t.bad) { errors.push(`${path}: malformed link ${href}`); continue; }
      if (t.path.startsWith('/api/')) continue;
      links.push({ from: path, path: t.path, frag: t.frag });
      if (!seen.has(t.path)) queue.push(t.path);
    }
  }
  for (const l of links) {
    const ids = seen.get(l.path);
    if (l.frag && ids && !ids.has(l.frag)) errors.push(`${l.from}: missing anchor ${l.path}#${l.frag}`);
  }
  // Retired paths: 301 straight to the new address, query kept, slash or not.
  for (const [from, to] of redirects) {
    for (const variant of [from, from + '/']) {
      try {
        const res = await fetchNoFollow(`${base}${variant}?utm_source=linkcheck`);
        const loc = res.headers.get('location') || '';
        if (res.status !== 301 || loc.replace(base, '').replace(SITE, '') !== `${to}?utm_source=linkcheck`) errors.push(`redirect ${variant}: HTTP ${res.status} → ${loc || '-'} (want 301 → ${to})`);
      } catch (e) { errors.push(`redirect ${variant}: ${e.message}`); }
    }
  }
  if (external) {
    const byHost = new Map();
    for (const [url, from] of ext) {
      const h = new URL(url).host;
      if (!byHost.has(h)) byHost.set(h, []);
      byHost.get(h).push([url, from]);
    }
    await Promise.all([...byHost.values()].map(async (list) => {
      for (const [url, from] of list) {
        let status = 0;
        try {
          let res = await fetch(url, { method: 'HEAD', redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; messora-linkcheck/1.0)' }, signal: AbortSignal.timeout(20_000) });
          if (res.status >= 400) res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; messora-linkcheck/1.0)' }, signal: AbortSignal.timeout(20_000) });
          status = res.status;
        } catch (e) { warnings.push(`${from}: ${url} → ${e.message}`); }
        // app.messora.tech is ours: its sign-in and sign-up must answer.
        const ours = /^https:\/\/app\.messora\.tech\//.test(url);
        if (status >= 400) (ours ? errors : warnings).push(`${from}: ${url} → HTTP ${status}`);
        await sleep(400);
      }
    }));
  }
  return { errors, warnings, pages: [...seen.values()].filter(Boolean).length, external: ext.size };
}

// ── CLI ────────────────────────────────────────────────────────────────────
/** Starts server/server.mjs on dist/ (live plans off) and returns its base URL and a stop function. */
async function serve() {
  const { spawn } = await import('node:child_process');
  const port = 4300 + Math.floor(Math.random() * 600);
  const child = spawn(process.execPath, [new URL('../server/server.mjs', import.meta.url).pathname], {
    env: { ...process.env, PORT: String(port), PLANS_API_URL: 'off', COMPANY_API_URL: 'off', GTAG_ID: '', GTM_ID: '', ADS_ID: '' }, stdio: 'ignore',
  });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${base}/healthz`)).ok) return { base, stop: () => child.kill() }; } catch { /* starting */ }
    await sleep(100);
  }
  child.kill();
  throw new Error('website server did not start');
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  let base = opt('--base');
  let stop = () => {};
  if (flag('--serve')) ({ base, stop } = await serve());
  process.on('exit', () => stop());
  if (base) {
    let r;
    try { r = await crawl(base, { external: flag('--external') || flag('--strict-external') }); } finally { stop(); }
    for (const w of r.warnings) console.warn(`warning: ${w}`);
    if (flag('--strict-external')) r.errors.push(...r.warnings.map((w) => `external: ${w}`));
    for (const e of r.errors) console.error(`error: ${e}`);
    console.log(`linkcheck ${base}: ${r.pages} pages, ${redirects.size} redirects, ${r.external} external links, ${r.errors.length} errors, ${r.warnings.length} warnings`);
    process.exitCode = r.errors.length ? 1 : 0;
  } else {
    const dist = new URL('../dist/', import.meta.url).pathname;
    const r = await checkDist(dist);
    for (const e of r.errors) console.error(`error: ${e}`);
    console.log(`linkcheck dist: ${r.pages} pages, ${redirects.size} redirects, ${r.errors.length} errors`);
    process.exitCode = r.errors.length ? 1 : 0;
  }
}
