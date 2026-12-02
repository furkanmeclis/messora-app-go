// node --test src/scripts/provider.test.ts
// The provider programme form's hand-over to the Messora API (server/provider.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore: a plain ES module of the site's server, without types
import { payload, fieldFor, forward, CONSENT_TEXT } from '../../server/provider.mjs';
// @ts-ignore: a plain ES module of the site's server, without types
import { forms } from '../../server/forms-spec.mjs';

const data = {
  company: 'EasyTrade Yazılım A.Ş.', name: 'Ayşe Demir', email: 'ayse@easytrade.com.tr', phone: '+90 532 123 45 67',
  website: '', volume: '50k_250k', message: 'E-fatura hatırlatmaları', consent: true,
};

test('the payload names the API fields and the consent shown', () => {
  const b = payload({ data, lang: 'tr', page: '/provider-programme', attribution: { ft_source: 'google' } });
  assert.deepEqual(b, {
    company: data.company, contact_name: 'Ayşe Demir', email: data.email, phone: data.phone,
    expected_monthly_messages: '50k_250k', use_case: data.message, locale: 'tr',
    consents: [{ key: 'kvkk', text: CONSENT_TEXT.tr }], source_page: '/provider-programme', attribution: { ft_source: 'google' },
  });
  const en = payload({ data: { ...data, website: 'https://easytrade.com.tr' }, lang: 'en', page: '', attribution: {} });
  assert.equal(en.locale, 'en');
  assert.equal(en.website, 'https://easytrade.com.tr');
  assert.equal(en.consents[0].text, CONSENT_TEXT.en);
  assert.ok(!('source_page' in en) && !('attribution' in en));
});

test('every form field maps to an API field and back', () => {
  for (const f of forms.provider.fields) {
    const api = { name: 'contact_name', volume: 'expected_monthly_messages', message: 'use_case', consent: 'consents' }[f.name as string] ?? f.name;
    assert.equal(fieldFor(api), f.name, f.name);
  }
  assert.equal(fieldFor('consents[0].text'), 'consent');
  assert.equal(fieldFor('nonsense'), '');
  // The Turkish consent text is the spec's label (the form shows it with a link).
  assert.equal(CONSENT_TEXT.tr, forms.provider.fields.find((f: { name: string }) => f.name === 'consent').label.tr);
});

const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('the API answer becomes the form answer', async () => {
  const body = payload({ data, lang: 'tr', page: '', attribution: {} });
  let sent: { url: string; init: RequestInit } | undefined;
  const ok = await forward({ url: 'https://api.test/x', body, ip: '203.0.113.9', fetchImpl: async (url: string, init: RequestInit) => {
    sent = { url, init };
    return new Response(JSON.stringify({ data: { reference: 'PA-7K2M9QXD' } }), { status: 202 });
  } });
  assert.deepEqual(ok, { status: 200, body: { ok: true, ref: 'PA-7K2M9QXD' } });
  assert.equal((sent!.init.headers as Record<string, string>)['X-Forwarded-For'], '203.0.113.9');
  assert.deepEqual(JSON.parse(String(sent!.init.body)), body);

  const bad = await forward({ url: 'https://api.test/x', body, fetchImpl: reply(422, { error: { code: 'VALIDATION_ERROR', details: [{ field: 'use_case' }] } }) });
  assert.deepEqual({ status: bad.status, body: bad.body }, { status: 422, body: { ok: false, field: 'message' } });
  assert.equal((await forward({ url: 'https://api.test/x', body, fetchImpl: reply(429, {}) })).status, 429);
  assert.equal((await forward({ url: 'https://api.test/x', body, fetchImpl: reply(500, {}) })).status, 502);
  assert.equal((await forward({ url: 'https://api.test/x', body, fetchImpl: async () => { throw new Error('down'); } })).status, 502);
  assert.equal((await forward({ url: 'off', body })).status, 502);
});
