// node --test src/scripts/voices.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { customers, hasReviews, quotes, quotesOf, reviewPages, type Quote } from '../data/voices.ts';
// @ts-ignore: a plain ES module of the site's server, without types
import { EXTRA, PHRASES } from '../../server/i18n.mjs';

const LANGS = ['tr', 'en', 'de', 'fr', 'it', 'es'] as const;
const quote: Quote = { id: '1', feature: 'inbox', text: 'x', lang: 'en', signedAs: '' };

test('without a comment or a customer there is no section and no page', () => {
  assert.equal(hasReviews([], []), false);
  assert.deepEqual(reviewPages(LANGS, [], []), []);
  assert.deepEqual(quotesOf('inbox', []), []);
});

test('with one, every language has the page', () => {
  assert.deepEqual(reviewPages(LANGS, [quote], []).map((p) => p.path),
    ['customer-reviews', 'en/customer-reviews', 'de/customer-reviews', 'fr/customer-reviews', 'it/customer-reviews', 'es/customer-reviews']);
  assert.equal(reviewPages(LANGS, [], [{ id: '2', name: 'x' }]).length, 6);
  assert.equal(quotesOf('inbox', [quote]).length, 1);
  assert.equal(quotesOf('ai', [quote]).length, 0);
});

test('every entry can be found again in the admin panel, once', () => {
  const ids = [...quotes, ...customers].map((x) => x.id);
  assert.ok(ids.every((id) => /^[0-9a-f-]{36}$/.test(id)));
  assert.equal(new Set(ids).size, ids.length);
});

// Nothing of it is rendered while the lists are empty, so the build cannot
// notice a missing translation.
test('its texts are translated before the first entry', () => {
  for (const s of ['Our customers', 'Customer reviews', 'What customers say', 'A Messora user', 'All reviews',
    'What people who use Messora say', 'Customer reviews of Messora for WhatsApp',
    'What people who use Messora every day say about its WhatsApp inbox, campaigns, AI agents and automations, published word for word with their permission.',
    'Published word for word, with their permission.'])
    for (const l of EXTRA) assert.ok(PHRASES[l][s], `${l}: ${s}`);
});
