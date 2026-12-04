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
  return out;
}

test('every server-side string has a translation in de, fr, it and es', () => {
  for (const lang of LANGS) {
    for (const plans of shapes()) {
      P.pricingCards(plans, lang, '/contact');
      P.compareTable(plans, lang);
      P.teaser(plans, lang);
      P.vatNote(plans, lang);
      P.phrases(plans, lang);
      P.plansLdJson(plans, 'pricing', lang);
    }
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
