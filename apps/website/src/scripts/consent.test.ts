import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONSENT_VERSION, consentState, destinations, gtmAllowed, parseConsent, withdrawnCookies, type Consent, type TagConfig } from './consent.ts';
// @ts-expect-error plain module of the server
import { csp, tagConfig } from '../../server/tags.mjs';

const answer = (a: boolean, m: boolean): Consent => ({ a, m, v: CONSENT_VERSION, t: 1 });
const cfg: TagConfig = { gtag: 'G-TEST1234', gtm: 'GTM-TEST123', ads: 'AW-123456789', mode: 'basic' };

test('basic mode: a tag runs only with the consent of its own category', () => {
  assert.deepEqual(destinations(cfg, null), []);
  assert.deepEqual(destinations(cfg, answer(false, false)), []);
  assert.deepEqual(destinations(cfg, answer(true, false)), ['G-TEST1234']);
  assert.deepEqual(destinations(cfg, answer(false, true)), ['AW-123456789']);
  assert.deepEqual(destinations(cfg, answer(true, true)), ['G-TEST1234', 'AW-123456789']);
});

test('the GTM container needs marketing consent, also in advanced mode', () => {
  for (const mode of ['basic', 'advanced'] as const) {
    assert.equal(gtmAllowed({ ...cfg, mode }, null), false);
    assert.equal(gtmAllowed({ ...cfg, mode }, answer(true, false)), false);
    assert.equal(gtmAllowed({ ...cfg, mode }, answer(false, true)), true);
  }
  assert.equal(gtmAllowed({ ...cfg, gtm: '' }, answer(true, true)), false);
  assert.deepEqual(destinations({ ...cfg, mode: 'advanced' }, null), ['G-TEST1234', 'AW-123456789']);
});

test('consent state follows the two categories', () => {
  assert.deepEqual(consentState(answer(true, false)), { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
});

test('answers to an older question and broken cookies do not count', () => {
  const raw = (o: unknown) => encodeURIComponent(JSON.stringify(o));
  assert.deepEqual(parseConsent(raw(answer(true, false))), answer(true, false));
  assert.equal(parseConsent(raw({ ...answer(true, true), v: CONSENT_VERSION - 1 })), null);
  assert.equal(parseConsent(raw({ ...answer(true, false), v: CONSENT_VERSION - 1 })), null);
  const refused = { ...answer(false, false), v: CONSENT_VERSION - 1 };
  assert.deepEqual(parseConsent(raw(refused)), refused, 'who refused everything is not asked again');
  assert.equal(parseConsent(raw({ a: 'yes', m: 1, v: CONSENT_VERSION })), null);
  assert.equal(parseConsent('%7Bbroken'), null);
  assert.equal(parseConsent(undefined), null);
});

test('withdrawing a category names its cookies only', () => {
  const names = ['msr_consent', '_ga', '_ga_TEST1234', '_gat', '_gcl_au', '_gcl_aw', '_gac_1'];
  assert.deepEqual(withdrawnCookies(names, answer(false, true)), ['_ga', '_ga_TEST1234']);
  assert.deepEqual(withdrawnCookies(names, answer(true, false)), ['_gcl_au', '_gcl_aw', '_gac_1']);
  assert.deepEqual(withdrawnCookies(names, answer(true, true)), []);
});

test('server: malformed ids are ignored', () => {
  const c = tagConfig({ GTAG_ID: 'G-1"</script>', GTM_ID: 'gtm-abc', ADS_ID: 'AW-x' });
  assert.deepEqual([c.gtag, c.gtm, c.ads, c.mode], ['', '', '', 'basic']);
});

test('server: the CSP allows Google only for the tags that are configured', () => {
  const media = 'https://media.example';
  const dir = (policy: string, name: string) => policy.split('; ').find((d) => d.startsWith(`${name} `));
  const none = csp(tagConfig({}), media);
  assert.doesNotMatch(none, /google|doubleclick/);
  assert.equal(dir(none, 'connect-src'), "connect-src 'self' https://status.messora.tech");
  assert.equal(dir(none, 'frame-src'), "frame-src 'none'");
  const ga = csp(tagConfig({ GTAG_ID: 'G-TEST1234' }), media);
  assert.equal(dir(ga, 'script-src'), "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com");
  assert.ok(dir(ga, 'connect-src')!.split(' ').includes('https://*.google-analytics.com'));
  assert.doesNotMatch(ga, /googleadservices/);
  const gtm = csp(tagConfig({ GTM_ID: 'GTM-TEST123' }), media);
  assert.equal(dir(gtm, 'script-src'), "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com");
  assert.doesNotMatch(gtm, /google-analytics|doubleclick/);
  assert.match(csp(tagConfig({ ADS_ID: 'AW-123456789' }), media), /googleadservices/);
});

test('server: the CSP allows the badge host of each enabled app store', async () => {
  const { APP_STORES, BADGE_HOST } = await import('../../server/app-stores.mjs');
  const img = csp(tagConfig({}), 'https://media.example').split('; ').find((d) => d.startsWith('img-src '))!.split(' ');
  assert.equal(img.includes(BADGE_HOST.ios), APP_STORES.ios.enabled);
  assert.equal(img.includes(BADGE_HOST.android), APP_STORES.android.enabled);
});
