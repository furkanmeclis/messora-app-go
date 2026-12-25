// node --test src/scripts/i18n.test.ts
// Server-side texts in every language (server/i18n.mjs): the forms, the
// e-mails and the plan blocks the server re-renders from the live API must
// have a translation for every string they can show, also for plan shapes
// the build did not render (the build checks only what it rendered).
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore: plain ES modules of the site's server, without types
import { LANGS, EXTRA, MISSES, PHRASES, localizeLinks, langOfPath, panelUrl, phrase } from '../../server/i18n.mjs';
// @ts-ignore
import { forms } from '../../server/forms-spec.mjs';
// @ts-ignore
import { confirmationMail } from '../../server/mail.mjs';
// @ts-ignore
import { payload } from '../../server/provider.mjs';
// @ts-ignore
import * as P from '../../server/plans-core.mjs';
import fallback from '../data/plans-fallback.json' with { type: 'json' };

// Every branch of the plan blocks: limits unlimited, custom, zero and missing; yearly discounts.
function shapes() {
  const base = P.normalize(fallback);
  const out = [base];
  out.push(base.map((p: any) => ({ ...p, limits: Object.fromEntries(Object.keys(p.limits).map((k) => [k, null])) })));
  out.push(base.map((p: any) => ({ ...p, yearly: p.monthly ? Math.round(p.monthly * 11) : null, limits: { ...p.limits, phone_numbers: 1, users: 1, ai_agents: 1, api_calls_per_month: 2_500_000, storage_bytes: 5e9 } })));
  out.push(base.map((p: any) => ({ ...p, custom: true, features: { ...p.features, public_api: false, webhooks: false, custom_domain: true, custom_smtp: true, byo_ai_keys: true } })));
  out.push(base.map((p: any) => ({ ...p, yearly: null, monthly: null, custom: true })));
  out.push(base.map((p: any) => ({ ...p, included: true })));
  out.push(base.map((p: any) => ({ ...p, tax: 0 })));
  out.push(base.map((p: any) => ({ ...p, taxName: 'Sales tax', tax: 0.08125 })));
  out.push(base.map((p: any) => ({ ...p, tax: 0.2 })));
  out.push(base.map((p: any) => ({ ...p, lira: null })));
  out.push(base.map((p: any) => ({ ...p, lira: p.lira && { ...p.lira, tax: 0 } })));
  return out;
}

test('every server-side string has a translation in de, fr, it and es', () => {
  for (const lang of LANGS) {
    for (const plans of shapes()) {
      P.pricingCards(plans, lang, '/contact');
      P.compareTable(plans, lang);
      P.teaser(plans, lang);
      P.taxNote(plans, lang);
      P.phrases(plans, lang);
      P.plansLdJson(plans, 'pricing', lang);
      P.extensionsTable(plans, lang);
      P.extensionLines(plans, ['ai-agents', 'public-api', 'webhooks', 'mcp'], lang);
    }
    // Every sentence of an extension's page: included everywhere, in some plans, only to buy.
    const base = P.normalize(fallback);
    const all = (state: string) => base.map((p: any) => ({ ...p, extensions: p.extensions.map((e: any) => ({ ...e, state })) }));
    for (const plans of [all('included'), all('purchasable'), base]) P.extensionLines(plans, ['mcp'], lang);
    for (const [type, spec] of Object.entries(forms) as [string, any][]) {
      if (spec.api) continue;
      const data = Object.fromEntries(spec.fields.map((f: any) => [f.name, f.type === 'checkbox' ? true : f.type === 'select' ? f.options[0].value : 'x']));
      confirmationMail({ type, spec, ref: 'MSR-C1-ABCDE', data, lang });
    }
    payload({ data: { company: 'x', name: 'x', email: 'x@y.z', phone: '1', volume: 'lt_10k', message: 'x' }, lang, page: '', attribution: {} });
  }
  const missing = [...MISSES].map((k) => k.replace('\u0000', ': '));
  assert.deepEqual(missing, [], `strings without a translation:\n${missing.join('\n')}`);
});

test('plan prices are dollars with TL beside them; another currency or shape is refused', () => {
  const [plan] = fallback.plans as any[];
  const only = (prices: object) => P.normalize({ plans: [{ ...plan, prices: { ...plan.prices, ...prices } }] });
  assert.equal(only({})[0].monthly, 29);
  assert.equal(only({ currency: 'TRY' }), null);
  assert.equal(only({ currency: undefined }), null);
  assert.equal(only({ currency: 'TRY', monthly_usd: undefined, monthly_try: 1290 }), null);
  assert.equal(only({ tax_rate_try: 20 }), null);
  assert.deepEqual(only({})[0].lira, { monthly: 1479, yearly: 14791, tax: 0.2, taxName: 'KDV' });
  assert.equal(only({ monthly_try: undefined, yearly_try: undefined })[0].lira, null);
  assert.deepEqual(P.normalize(P.toApiShape(P.normalize(fallback))), P.normalize(fallback));
  const ld = JSON.parse(P.plansLdJson(P.normalize(fallback), 'pricing', 'en'))['@graph'];
  assert.deepEqual([ld[0].offers.priceCurrency, ld[0].offers.lowPrice, ld[1].offers.priceCurrency, ld[1].offers.price], ['USD', 29, 'USD', 29]);
  assert.equal(ld[1].offers.priceSpecification.valueAddedTaxIncluded, false);
  const trLd = JSON.parse(P.plansLdJson(P.normalize(fallback), 'pricing', 'tr'))['@graph'];
  assert.deepEqual([trLd[0].offers.priceCurrency, trLd[0].offers.lowPrice, trLd[1].offers.price], ['TRY', 1479, 1479]);
});

test('Turkish pages show TL + KDV and never dollars; other languages show dollars', () => {
  const plans = P.normalize(fallback);
  assert.equal(P.lira(1233, 'tr'), '1.233 TL');
  assert.equal(P.lira(1232.5, 'tr'), '1.232,50 TL');
  const tr = P.pricingCards(plans, 'tr', '/iletisim') + P.teaser(plans, 'tr') + P.taxNote(plans, 'tr');
  assert.match(tr, /1\.479 TL/);
  assert.match(tr, /\+ KDV \/ ay/);
  assert.doesNotMatch(tr, /\$|USD/);
  assert.match(P.taxNote(plans, 'tr'), /%20 KDV dahil aylık: Başlangıç 1\.774,80 TL/);
  assert.equal(P.phrases(plans, 'tr').lead, 'Fiyatlar TL + KDV, aylık.');
  assert.equal(P.phrases(plans, 'tr').tax, 'Hayır. Fiyatlar TL’dir ve KDV hariçtir.');
  assert.equal(P.phrases(plans, 'tr').from, 'aylık 1.479 TL + KDV ile başlar');
  // Abroad: dollars, no Turkish VAT, and no TL amount.
  const en = P.pricingCards(plans, 'en', '/en/contact') + P.taxNote(plans, 'en');
  assert.match(en, /<p class="price">\$29<\/p>/);
  assert.doesNotMatch(en, / TL\b|1,479/);
  assert.match(P.taxNote(plans, 'en'), /businesses abroad pay in US dollars, without Turkish VAT/);
  assert.equal(P.phrases(plans, 'en').lead, 'Prices in US dollars per month.');
  // Without TL prices for every plan the Turkish pages fall back to dollars.
  const noTry = plans.map((p: any, i: number) => (i ? p : { ...p, lira: null }));
  assert.match(P.pricingCards(noTry, 'tr', '/iletisim'), /\$/);
});

test('the tax is added to the price or contained in it', () => {
  const plans = P.normalize(fallback).map((p: any) => ({ ...p, tax: 0.2 }));
  assert.equal(P.withTax(plans[1]), 82.8);
  assert.equal(P.withTax({ ...plans[1], included: true }), 69);
  assert.equal(P.withTax({ ...plans[1], monthly: 0.03 }), 0.04); // 0.6 of a cent
  assert.equal(P.usd(29, 'en'), '$29');
  assert.equal(P.usd(24.17, 'en'), '$24.17');
  assert.equal(P.phrases(plans, 'en').from, 'start at $29 + VAT per month');
  assert.match(P.taxNote(plans, 'en'), /Monthly with 20% VAT: Starter \$34\.80/);
  const incl = plans.map((p: any) => ({ ...p, included: true }));
  assert.equal(P.phrases(incl, 'en').from, 'start at $29 per month including VAT');
  assert.doesNotMatch(P.taxNote(incl, 'en'), /Monthly with/);
  assert.match(P.pricingCards(incl, 'en', '/contact'), /\/ month, VAT included/);
});

test('limits read as in the panel: storage in units of 1024, no limit is unlimited', () => {
  const plans = P.normalize(fallback).map((p: any, i: number) => ({ ...p, limits: { ...p.limits, storage_bytes: [5, 20, 100][i] ? [5, 20, 100][i] * 1024 ** 3 : null } }));
  const html = P.compareTable(plans, 'tr');
  assert.match(html, /<td>5 GB<\/td><td>20 GB<\/td><td>100 GB<\/td><td>Sınırsız<\/td>/);
  assert.match(html, /<th scope="row">Kullanıcı<\/th><td>2<\/td><td>5<\/td><td>12<\/td><td>Sınırsız<\/td>/);
});

test('the extensions block: included, available to buy or not offered, never a price', () => {
  const plans = P.normalize(fallback);
  const html = P.extensionsTable(plans, 'tr');
  assert.match(html, /<caption class="sr-only">Paketlere dahil eklentiler<\/caption>/);
  assert.match(html, /Satın alınabilir/);
  assert.match(html, /href="\/market\/public-api">Public API<\/a>/);
  assert.doesNotMatch(html, /\$|TL|USD/);
  // The MCP packs follow MCP, indented.
  const keys = [...html.matchAll(/market\/([a-z-]+)(?:#([a-z-]+))?"/g)].map((m) => m[2] ?? m[1]);
  assert.equal(keys.indexOf('mcp') + 1, keys.indexOf('ai-assistant'));
  // The "MCP: …" packs share one row, which names those a plan sells separately.
  const de = P.extensionsTable(plans, 'de');
  assert.equal(de.match(/MCP-Pakete/g)?.length, 1);
  assert.doesNotMatch(de, /MCP: |Kaufbar/);
  assert.match(de, /Teilweise enthalten<span class="hint">Zubuchbar: Automatisierungen, Kampagnen und Webhooks<\/span>/);
  // Which plans include it, in the page's language.
  assert.equal(P.includedIn(plans, 'mcp', 'tr'), 'Büyüme, Pro ve Kurumsal paketlerine dahil.');
  assert.equal(P.includedIn(plans, 'mcp', 'en'), 'Included in Growth, Pro and Enterprise.');
  assert.equal(P.includedIn(plans, 'webhooks', 'en'), 'Included in every plan.');
  assert.equal(P.includedIn(plans, 'unknown', 'en'), '');
  // Hidden on every plan: no row; no extensions at all (an older API): no block.
  const hidden = plans.map((p: any) => ({ ...p, extensions: p.extensions.map((e: any) => (e.key === 'mcp-webhooks' ? { ...e, state: 'hidden' } : e)) }));
  assert.doesNotMatch(P.extensionsTable(hidden, 'en'), /(, | and )webhooks/);
  assert.equal(P.extensionsTable(plans.map((p: any) => ({ ...p, extensions: [] })), 'en'), '');
  // Malformed entries are dropped; a missing translation is the English name.
  const [plan] = fallback.plans as any[];
  const odd = P.normalize({ plans: [{ ...plan, extensions: [{ key: 'X!', state: 'included' }, { key: 'twenty', name: { en: 'Twenty' }, state: 'purchasable' }, { key: 'zap', state: 'free' }] }] });
  assert.deepEqual(odd[0].extensions, [{ key: 'twenty', name: { tr: 'Twenty', en: 'Twenty', de: 'Twenty', fr: 'Twenty', it: 'Twenty', es: 'Twenty' }, package: null, state: 'purchasable' }]);
  assert.deepEqual(P.normalize({ plans: [{ ...plan, extensions: undefined }] })[0].extensions, []);
  // The server re-renders both blocks from live data.
  const page = P.slot('exts:en', P.extensionsTable(plans, 'en')) + P.slot('inc.mcp:fr', P.extensionLines(plans, ['mcp'], 'fr'));
  const live = plans.map((p: any) => ({ ...p, extensions: p.extensions.map((e: any) => ({ ...e, state: 'included' })) }));
  const out = P.rerender(page, plans, live, () => '/contact');
  assert.doesNotMatch(out, /Available to buy/);
  assert.match(out, /Incluse dans toutes les offres\./);
});

test('form labels exist in every language', () => {
  for (const spec of Object.values(forms) as any[]) {
    for (const f of spec.fields) {
      for (const l of LANGS) {
        assert.ok(f.label[l], `${f.name} ${l}`);
        for (const o of f.options ?? []) assert.ok(o.label[l], `${f.name}.${o.value} ${l}`);
      }
    }
  }
});

test('translations keep placeholders and links', () => {
  for (const l of EXTRA) {
    for (const [en, tx] of Object.entries(PHRASES[l]) as [string, string][]) {
      const ph = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();
      assert.equal(ph(tx), ph(en), `${l}: placeholders differ in ${JSON.stringify(en)}`);
      const links = (s: string) => (s.match(/\]\([^)]+\)/g) ?? []).sort().join();
      assert.equal(links(tx), links(en), `${l}: Markdown links differ in ${JSON.stringify(en)}`);
    }
  }
});

test('links in translations point at the same page in the language', () => {
  assert.equal(localizeLinks('See [prices](/en/pricing#meta-fees) and [the guide](/en/blog/x).', 'de'), 'See [prices](/de/pricing#meta-fees) and [the guide](/en/blog/x).');
  assert.equal(localizeLinks('<a href="/en/security">x</a> [home](/en)', 'fr'), '<a href="/fr/security">x</a> [home](/fr)');
  assert.equal(localizeLinks('[help](/en/help/campaigns)', 'it'), '[help](/en/help/campaigns)');
  assert.equal(langOfPath('/de/pricing'), 'de');
  assert.equal(langOfPath('/en'), 'en');
  assert.equal(langOfPath('/pricing'), 'tr');
  assert.equal(langOfPath('/demo'), 'tr');
  assert.equal(phrase('tr', 'a', 'b'), 'a');
  assert.equal(phrase('en', 'a', 'b'), 'b');
});

test('links into the panel carry the language of the page', () => {
  for (const lang of LANGS) assert.equal(panelUrl('/login', lang), `https://app.messora.tech/login?lang=${lang}`);
  assert.equal(panelUrl('/signup', 'xx'), 'https://app.messora.tech/signup?lang=en');
  const cards = P.pricingCards(P.normalize(fallback), 'es', '/es/contact');
  assert.ok(cards.includes('https://app.messora.tech/signup?lang=es'));
  assert.ok(!/app\.messora\.tech\/signup(?!\?lang=es)/.test(cards));
});
