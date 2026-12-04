// Live data in the static pages. The build renders the plan blocks and the
// company details from snapshots (dist/plans-snapshot.json,
// dist/company-snapshot.json). This module keeps the live API responses in
// memory and, when one differs from its snapshot, renders the affected pages
// again with both. Requests never wait for an API: until the first fetch
// succeeds the snapshot is used, and when an API is down or returns an
// unexpected shape, the last good copy stays.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { normalize, hashPlans, rerender, phrases, PLANS_API_URL } from './plans-core.mjs';
import { normalizeCompany, normalizeSnapshot, fillCompany, COMPANY_API_URL } from './company-core.mjs';
import { LANGS, prefix } from './i18n.mjs';

const RETRY = 60_000;
const MAX_PAGES = 200; // rendered pages kept in memory, with their compressed copies

/** One API: fetched in the background, with a timeout, If-None-Match and the last good copy. */
function source({ name, url, ttl, normalize, hash, log }) {
  const s = { snapshot: null, snapHash: '', live: null, liveHash: '', fetchedAt: 0 };
  let etag = '', inflight = null;
  s.refresh = () => {
    if (inflight || !url || url === 'off') return inflight;
    inflight = (async () => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json', ...(etag ? { 'If-None-Match': etag } : {}) } });
        if (res.status === 304 && s.live) { s.fetchedAt = Date.now(); return; }
        if (!res.ok) throw new Error(`status ${res.status}`);
        const data = normalize(await res.json());
        if (!data) throw new Error('unexpected shape');
        const h = hash(data);
        if (h !== s.liveHash) log({ event: `${name}_updated`, hash: h, sameAsBuild: h === s.snapHash });
        s.live = data; s.liveHash = h; etag = res.headers.get('etag') || ''; s.fetchedAt = Date.now();
      } catch (e) {
        log({ event: `${name}_fetch_failed`, err: e.message });
        s.fetchedAt = Date.now() - ttl + Math.min(RETRY, ttl); // keep what we have, try again in a minute
      } finally { inflight = null; }
    })();
    return inflight;
  };
  s.touch = () => { if (Date.now() - s.fetchedAt > ttl) s.refresh(); };
  s.changed = () => !!s.snapshot && !!s.live && s.liveHash !== s.snapHash;
  s.setSnapshot = (data) => { s.snapshot = data; s.snapHash = data ? hash(data) : ''; };
  s.state = () => ({ snapshot: s.snapHash, live: s.liveHash || null, fetchedAt: s.fetchedAt });
  return s;
}

const digest = (v) => createHash('sha256').update(v).digest('base64url').slice(0, 16);

export function createLivePages({ dist, log, plansUrl = process.env.PLANS_API_URL || PLANS_API_URL, companyUrl = process.env.COMPANY_API_URL || COMPANY_API_URL, plansTtl = 5 * 60_000, companyTtl = 2 * 60_000 }) {
  const plans = source({ name: 'plans', url: plansUrl, ttl: plansTtl, normalize, hash: hashPlans, log });
  const company = source({ name: 'company', url: companyUrl, ttl: companyTtl, normalize: normalizeCompany, hash: (c) => digest(JSON.stringify(c)), log });
  const planPages = new Set(), companyPages = new Set();
  const cache = new Map(); // file -> { key, body, gz, br, etag }, least recently used first
  const contact = (l) => `${prefix(l)}/contact`;

  async function snapshot(src, file, read) {
    try { src.setSnapshot(read(JSON.parse(await readFile(join(dist, file), 'utf8')))); }
    catch (e) { log({ event: 'snapshot_missing', file, err: e.message }); }
  }

  async function init() {
    await Promise.all([snapshot(plans, 'plans-snapshot.json', normalize), snapshot(company, 'company-snapshot.json', normalizeSnapshot)]);
    const marks = plans.snapshot ? ['data-ps="', 'data-plans-ld="', ...LANGS.flatMap((l) => Object.values(phrases(plans.snapshot, l)).filter(Boolean))] : [];
    const walk = async (d) => {
      for (const e of await readdir(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) await walk(p);
        else if (e.name.endsWith('.html')) {
          const html = await readFile(p, 'utf8');
          if (marks.some((m) => html.includes(m))) planPages.add(p);
          if (company.snapshot && html.includes(' data-co')) companyPages.add(p);
        }
      }
    };
    await walk(dist);
    log({ event: 'live_init', planPages: planPages.size, companyPages: companyPages.size, plans: plansUrl, company: companyUrl });
    plans.refresh();
    // On a timer, not with the visits: a correction to a legal text must not wait for the second reader.
    company.refresh();
    setInterval(company.touch, Math.min(companyTtl, RETRY) / 2).unref();
  }

  /** Returns a page rendered with the live data, or null when the static file is current. */
  async function page(full) {
    const hasPlans = planPages.has(full), hasCompany = companyPages.has(full);
    if (hasPlans) plans.touch();
    const newPlans = hasPlans && plans.changed() ? plans.live : null;
    const newCompany = hasCompany && company.changed() ? company.live : null;
    if (!newPlans && !newCompany) return null;
    const key = `${newPlans ? plans.liveHash : ''}/${newCompany ? company.liveHash : ''}`;
    const hit = cache.get(full);
    if (hit?.key === key) { cache.delete(full); cache.set(full, hit); return hit; }
    try {
      let html = await readFile(full, 'utf8');
      // Plans first: they replace price phrases anywhere in the page, which must not touch a company value.
      if (newPlans) html = rerender(html, plans.snapshot, newPlans, contact);
      if (newCompany) html = fillCompany(html, newCompany);
      const body = Buffer.from(html);
      const entry = {
        key, body, etag: `W/"l-${digest(body)}"`,
        gz: gzipSync(body, { level: 6 }),
        br: brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
      };
      cache.delete(full); cache.set(full, entry);
      if (cache.size > MAX_PAGES) cache.delete(cache.keys().next().value);
      return entry;
    } catch (e) {
      log({ event: 'live_render_failed', err: e.message });
      return null;
    }
  }

  return { init, page, refresh: () => Promise.all([plans.refresh(), company.refresh()]), state: () => ({ plans: plans.state(), company: company.state() }) };
}
