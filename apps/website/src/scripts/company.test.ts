// node --test src/scripts/company.test.ts
// Company details from the public API (server/company-core.mjs) and the pages
// rendered with them and with live plans (server/live-pages.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';
// @ts-ignore: plain ES modules of the site's server, without types
import { LANGS, EXTRA, PHRASES } from '../../server/i18n.mjs';
// @ts-ignore
import * as C from '../../server/company-core.mjs';
// @ts-ignore
import * as P from '../../server/plans-core.mjs';
// @ts-ignore
import { createLivePages } from '../../server/live-pages.mjs';
import { tokenHtml } from '../config/company.ts';
import fallback from '../data/plans-fallback.json' with { type: 'json' };

const unset = {
  company_name: null, mersis_no: null, trade_registry_office: null, trade_registry_number: null, tax_office: null, tax_number: null,
  address: null, registered_city: null, kep_address: null, phone: null, data_controller_contact: null,
};
const full = {
  company_name: 'Örnek A.Ş.', mersis_no: '0000000000000000', trade_registry_office: 'İstanbul', trade_registry_number: '000000-0', tax_office: 'Beşiktaş',
  tax_number: '0000000000', address: 'Örnek Sok. 1', registered_city: 'İstanbul', kep_address: 'ornek@hs01.kep.tr', phone: '+90 212 000 00 00', data_controller_contact: 'Deniz Örnek',
};
const get = (d: object) => C.normalizeCompany({ data: d });

/** A page with every place, as the build renders it. */
const page = (c: any, lang: string, extra = '') => `<head><script type="application/ld+json" data-co-ld>${C.ldJson({ '@context': 'https://schema.org', '@graph': [{ '@type': 'Organization', '@id': 'https://messora.tech/#org', name: 'Messora', ...C.orgFields(c) }, { '@type': 'WebPage', dateModified: '2026-12-01' }] })}</script></head>
${Object.keys(C.FIELDS).map((k) => `<td>${C.field(c, k, lang)}</td>`).join('')}${C.cardList(c, lang)}${extra}<footer>${C.footerLine(c, lang)}</footer>`;
const ld = (html: string) => JSON.parse(html.match(/data-co-ld>([\s\S]*?)<\/script>/)![1])['@graph'];

test('only the expected shape is taken', () => {
  for (const bad of [null, [], {}, { data: {} }, { data: [] }, { data: null }, { error: {} }, { data: { ...full, phone: 5 } }, { data: { company_name: 'X' } }]) assert.equal(C.normalizeCompany(bad), null, JSON.stringify(bad));
  assert.deepEqual(get(unset), C.emptyCompany());
  const c = C.normalizeCompany({ data: { ...full, bank_accounts: [{ iban: 'TR00' }], invoice_note: 'internal note' } });
  assert.deepEqual(Object.keys(c).sort(), Object.keys(C.FIELDS).sort());
  assert.ok(!JSON.stringify(c).includes('TR00') && !JSON.stringify(c).includes('internal note'));
  assert.equal(c.ticaretSicil, 'İstanbul / 000000-0');
  assert.equal(get({ ...unset, trade_registry_number: '1' }).ticaretSicil, '1');
  assert.equal(get({ ...unset, phone: ' \n\u202E ' }).telefon, null);
  assert.deepEqual(C.normalizeSnapshot(JSON.parse(JSON.stringify(c))), c);
});

test('filling a page equals building it with the values, in both directions and every language', () => {
  for (const lang of LANGS) {
    const states = [C.emptyCompany(), get(full), get({ ...unset, company_name: 'Yarım Ltd.', tax_office: 'Beşiktaş' })];
    for (const a of states) for (const b of states) assert.equal(C.fillCompany(page(a, lang), b), page(b, lang), lang);
  }
});

test('unset fields: placeholder in texts, nothing in the footer, the card and the structured data', () => {
  const html = page(C.emptyCompany(), 'tr');
  assert.equal(html.match(/class="ph"/g)!.length, Object.keys(C.FIELDS).length);
  assert.match(html, /<footer><span data-co-line="tr" hidden><\/span><\/footer>/);
  assert.equal(C.cardList(C.emptyCompany(), 'tr').match(/<dt>/g)!.length, 3);
  assert.deepEqual(Object.keys(ld(html)[0]), ['@type', '@id', 'name']);
  // A city alone is not an address.
  assert.deepEqual(C.orgFields(get({ ...unset, registered_city: 'İstanbul' })), {});
});

test('values are text, never markup', () => {
  const evil = '</script><img src=x onerror="a">\'&amp; $& $1 | **b** [c](d)';
  const c = get(Object.fromEntries(Object.keys(full).map((k) => [k, evil])));
  const html = C.fillCompany(page(C.emptyCompany(), 'en'), c);
  assert.ok(!html.includes('<img'));
  assert.equal(html.match(/<\/script>/g)!.length, 1);
  assert.ok(html.includes('$&amp; $1 | **b** [c](d)'));
  assert.equal(ld(html)[0].legalName, evil);
  // Escaped values are still found when they change again.
  assert.equal(C.fillCompany(html, C.emptyCompany()), page(C.emptyCompany(), 'en'));
});

test('every label has a translation', () => {
  const missing: string[] = [];
  (globalThis as any).__msrI18nMiss = (lang: string, en: string) => missing.push(`${lang}: ${en}`);
  for (const lang of EXTRA) page(get(full), lang), page(C.emptyCompany(), lang);
  delete (globalThis as any).__msrI18nMiss;
  assert.deepEqual(missing, []);
  assert.ok(PHRASES.de);
});

test('the server follows both APIs and keeps the last good copy', async (t) => {
  const dist = mkdtempSync(join(tmpdir(), 'live-'));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const plans = P.normalize(fallback);
  const cards = P.slot('cards:en', P.pricingCards(plans, 'en', '/en/contact'));
  writeFileSync(join(dist, 'plans-snapshot.json'), JSON.stringify(P.toApiShape(plans)));
  writeFileSync(join(dist, 'company-snapshot.json'), JSON.stringify(C.emptyCompany()));
  writeFileSync(join(dist, 'pricing.html'), page(C.emptyCompany(), 'en', cards));
  writeFileSync(join(dist, 'terms.html'), page(C.emptyCompany(), 'tr'));
  writeFileSync(join(dist, 'plain.html'), '<p>plain</p>');

  let company: any = { data: unset }, catalog: any = P.toApiShape(plans), status = 200;
  const api = createServer((req, res) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/company' ? company : catalog));
  }).listen(0, '127.0.0.1');
  t.after(() => api.close());
  await new Promise((r) => api.once('listening', r));
  const base = `http://127.0.0.1:${(api.address() as any).port}`;
  const live = createLivePages({ dist, log: () => {}, plansUrl: `${base}/plans`, companyUrl: `${base}/company`, plansTtl: 1e9, companyTtl: 1e9 });
  await live.init();
  const at = (f: string) => live.page(join(dist, f));
  const sync = async () => { await live.refresh(); await sleep(5); await live.refresh(); };

  await sync();
  assert.equal(await at('pricing.html'), null, 'same as the build: the static file');

  company = { data: { ...full, company_name: 'A < B' } };
  await sync();
  const one = await at('pricing.html');
  assert.equal(one.body.toString(), page(get(company.data), 'en', cards));
  assert.equal(gunzipSync(one.gz).toString(), one.body.toString());
  assert.equal(brotliDecompressSync(one.br).toString(), one.body.toString());
  assert.equal(await at('pricing.html'), one, 'rendered once');
  assert.equal(await at('plain.html'), null);

  // Both at once; a page without plans has company details only.
  const dearer = plans.map((p: any) => ({ ...p, monthly: p.monthly && p.monthly + 111 }));
  catalog = P.toApiShape(dearer);
  await sync();
  const both = await at('pricing.html');
  assert.equal(both.body.toString(), page(get(company.data), 'en', P.slot('cards:en', P.pricingCards(dearer, 'en', '/en/contact'))));
  assert.notEqual(both.etag, one.etag);
  const terms = await at('terms.html');
  assert.equal(terms.body.toString(), page(get(company.data), 'tr'));

  // Errors and unexpected answers change nothing.
  status = 503; await sync();
  assert.equal((await at('terms.html')).etag, terms.etag);
  status = 200; company = { data: {} }; await sync();
  assert.equal((await at('terms.html')).etag, terms.etag);

  // An emptied field goes; with everything empty the static file is current again.
  company = { data: { ...full, phone: null } }; await sync();
  assert.ok(!(await at('terms.html')).body.includes(full.phone));
  company = { data: unset }; await sync();
  assert.equal(await at('terms.html'), null);
  assert.ok(readFileSync(join(dist, 'terms.html'), 'utf8').includes('class="ph"'));
});

test('the running server: values, ETag, compressed copies and the 404 page', async (t) => {
  const dist = mkdtempSync(join(tmpdir(), 'site-'));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  const plans = P.normalize(fallback);
  writeFileSync(join(dist, 'plans-snapshot.json'), JSON.stringify(P.toApiShape(plans)));
  writeFileSync(join(dist, 'company-snapshot.json'), JSON.stringify(C.emptyCompany()));
  const cards = (list: any) => P.slot('cards:tr', P.pricingCards(list, 'tr', '/contact'));
  writeFileSync(join(dist, 'pricing.html'), page(C.emptyCompany(), 'tr', cards(plans)));
  writeFileSync(join(dist, '404.html'), page(C.emptyCompany(), 'tr'));

  const evil = { ...full, company_name: '<script>alert(1)</script>' };
  const dearer = plans.map((p: any) => ({ ...p, monthly: p.monthly && p.monthly + 111 }));
  const api = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/company' ? { data: evil } : P.toApiShape(dearer)));
  }).listen(0, '127.0.0.1');
  t.after(() => api.close());
  await once(api, 'listening');
  const apiBase = `http://127.0.0.1:${(api.address() as any).port}`;
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = (probe.address() as any).port;
  await new Promise((r) => probe.close(r));

  const site = spawn(process.execPath, [fileURLToPath(new URL('../../server/server.mjs', import.meta.url))], {
    env: { ...process.env, PORT: String(port), DIST_DIR: dist, PLANS_API_URL: `${apiBase}/plans`, COMPANY_API_URL: `${apiBase}/company`, RESEND_API_KEY: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => site.kill('SIGKILL'));
  let out = '';
  site.stdout.on('data', (d) => { out += d; });
  for (let i = 0; i < 300 && !['"listen"', 'plans_updated', 'company_updated'].every((e) => out.includes(e)); i++) await sleep(50);

  // node:http, so that the compressed bytes arrive as they were sent.
  const ask = (path: string, headers: Record<string, string> = {}) => new Promise<{ status: number; headers: any; body: Buffer }>((ok, no) => {
    request({ host: 'localhost', port, path, headers }, (r) => {
      const parts: Buffer[] = [];
      r.on('data', (d) => parts.push(d));
      r.on('end', () => ok({ status: r.statusCode!, headers: r.headers, body: Buffer.concat(parts) }));
    }).on('error', no).end();
  });
  const plain = await ask('/pricing');
  assert.equal(plain.status, 200);
  assert.equal(plain.body.toString(), page(get(evil), 'tr', cards(dearer)), out);
  assert.ok(!plain.body.includes('<script>alert'));
  const gz = await ask('/pricing', { 'accept-encoding': 'gzip' });
  const br = await ask('/pricing', { 'accept-encoding': 'gzip, br' });
  assert.deepEqual([gz.headers['content-encoding'], br.headers['content-encoding']], ['gzip', 'br']);
  assert.ok(gunzipSync(gz.body).equals(plain.body) && brotliDecompressSync(br.body).equals(plain.body));
  assert.equal((await ask('/pricing', { 'if-none-match': plain.headers.etag })).status, 304);
  assert.equal((await ask('/pricing', { 'if-none-match': 'W/"old"' })).status, 200);

  const missing = await ask('/no-such-page');
  assert.equal(missing.status, 404);
  assert.equal(missing.headers['cache-control'], 'no-store');
  assert.equal(missing.body.toString(), page(get(evil), 'tr'));
  assert.equal((await ask('/no-such-page', { 'if-none-match': missing.headers.etag })).status, 404);
});

test('every token of the legal texts is known, and a value is never read as Markdown', () => {
  const dir = new URL('../content/legal/', import.meta.url);
  for (const lang of LANGS) for (const f of readdirSync(new URL(`${lang}/`, dir))) {
    for (const [, key] of readFileSync(new URL(`${lang}/${f}`, dir), 'utf8').matchAll(/\{\{\s*(\w+)\s*\}\}/g)) {
      // {{name}} and the like are examples of message variables.
      if (['email', 'message', 'name', 'phone'].includes(key)) continue;
      assert.ok(tokenHtml(key, lang), `${lang}/${f}: {{${key}}}`);
    }
  }
  // The loader puts placeholders in; fillCompany finds them after rendering.
  const c = get({ ...full, address: 'a | **b**' });
  assert.equal(C.fillCompany(`<td>${tokenHtml('adres', 'tr')}</td>`, c), '<td><span data-co="adres:tr">a | **b**</span></td>');
});
