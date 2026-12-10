// node --test src/scripts/attribution.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consentParams, decode, encode, formSummary, inviteFrom, signupParams, touchOf, update, withoutClickIds, type Attribution } from './attribution.ts';

const day = 86_400_000;
const T0 = Date.UTC(2026, 10, 1);
const visit = (o: Partial<Parameters<typeof update>[1]> = {}) => ({ search: '', referrer: '', path: '/', now: T0, clickIds: false, ...o });

test('first visit with campaign parameters is first and last touch', () => {
  const a = update(null, visit({ search: '?utm_source=google&utm_medium=cpc&utm_campaign=tr-search&gclid=abc', path: '/lp/whatsapp-crm' }));
  assert.equal(a.ft.source, 'google');
  assert.equal(a.ft.medium, 'cpc');
  assert.equal(a.ft.campaign, 'tr-search');
  assert.equal(a.ft.lp, '/lp/whatsapp-crm');
  assert.equal(a.ft.gclid, undefined, 'no click id without marketing consent');
  assert.deepEqual(a.lt, a.ft);
});

test('click identifiers are kept with marketing consent', () => {
  const a = update(null, visit({ search: '?gclid=abc&fbclid=xyz', clickIds: true }));
  assert.equal(a.ft.gclid, 'abc');
  assert.equal(a.ft.fbclid, 'xyz');
  assert.equal(withoutClickIds(a).ft.gclid, undefined);
});

test('internal navigation keeps the touches; a new campaign moves the last touch only', () => {
  const first = update(null, visit({ search: '?utm_source=newsletter', path: '/blog/x' }));
  const nav = update(first, visit({ referrer: 'https://messora.tech/blog/x', path: '/pricing', now: T0 + 1000 }));
  assert.equal(nav, first);
  const later = update(nav, visit({ referrer: 'https://www.linkedin.com/feed/', path: '/features', now: T0 + 3 * day }));
  assert.equal(later.ft.source, 'newsletter');
  assert.equal(later.lt.ref, 'www.linkedin.com');
  assert.equal(later.lt.source, undefined);
  assert.equal(later.lt.lp, '/features');
});

test('first touch expires after 90 days', () => {
  const first = update(null, visit({ search: '?utm_source=a' }));
  const again = update(first, visit({ now: T0 + 91 * day, path: '/en' }));
  assert.equal(again.ft.source, undefined);
  assert.equal(again.ft.lp, '/en');
});

test('referrer is only the host name; our own hosts are not referrers', () => {
  assert.equal(touchOf(visit({ referrer: 'https://www.google.com/search?q=secret' })).touch.ref, 'www.google.com');
  assert.equal(touchOf(visit({ referrer: 'https://app.messora.tech/login' })).fresh, false);
});

test('values are clipped and control characters dropped', () => {
  const t = touchOf(visit({ search: `?utm_source=${'x'.repeat(500)}&utm_medium=a%0Ab` })).touch;
  assert.equal(t.source!.length, 100);
  assert.equal(t.medium, 'ab');
});

test('cookie round trip and garbage', () => {
  const a = update(null, visit({ search: '?utm_source=a' }));
  assert.deepEqual(decode(encode(a)), a);
  assert.equal(decode('%7Bbad'), null);
  assert.equal(decode(encode({ v: 2 } as unknown as Attribution)), null);
});

test('sign-up parameters: last touch plain, first touch ft_', () => {
  const first = update(null, visit({ search: '?utm_source=google&utm_campaign=c1', path: '/lp/whatsapp-crm' }));
  const a = update(first, visit({ search: '?utm_source=meta&utm_medium=paid_social', now: T0 + day, path: '/pricing' }));
  const p = signupParams(a);
  assert.equal(p.utm_source, 'meta');
  assert.equal(p.utm_medium, 'paid_social');
  assert.equal(p.lp, '/pricing');
  assert.equal(p.ft_source, 'google');
  assert.equal(p.ft_campaign, 'c1');
  assert.equal(p.ft_lp, '/lp/whatsapp-crm');
  assert.equal(p.ft_at, new Date(T0).toISOString());
  assert.equal(formSummary(a).first_source, 'google');
});

test('a single touch is sent once (no ft_ copy)', () => {
  const p = signupParams(update(null, visit({ search: '?utm_source=google' })));
  assert.equal(p.utm_source, 'google');
  assert.equal(Object.keys(p).some((k) => k.startsWith('ft_')), false);
});

test('an invitation code is read from the link and cleaned', () => {
  assert.equal(inviteFrom('?invite=k7m2-qx9p&utm_source=x'), 'K7M2QX9P');
  assert.equal(inviteFrom('?invite=ab'), undefined);
  assert.equal(inviteFrom('?invite=%3Cb%3E'), undefined);
  assert.equal(inviteFrom('?utm_source=x'), undefined);
});

test('sign-up links carry only what the visitor allowed', () => {
  const ga = { client: '123.456', session: '789' };
  assert.deepEqual(consentParams(null, ga), {});
  assert.deepEqual(consentParams({ a: false, m: false }, ga), {});
  assert.deepEqual(consentParams({ a: false, m: true }, ga), { mc: '1' });
  assert.deepEqual(consentParams({ a: true, m: false }, ga), { cid: '123.456', sid: '789' });
  assert.deepEqual(consentParams({ a: true, m: true }, {}), { mc: '1' }, 'a blocked tag gives no ids');
});
