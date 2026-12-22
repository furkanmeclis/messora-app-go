import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legalLinksFor, regionDefaults, suggestRegion } from './region.ts';

test('the region is suggested from the time zone, then the languages', () => {
    assert.equal(suggestRegion(['tr-TR'], 'Europe/Istanbul'), 'TR');
    assert.equal(suggestRegion(['en-US'], 'Europe/Berlin'), 'DE');
    assert.equal(suggestRegion(['en'], 'UTC'), null);
    assert.equal(suggestRegion(['tr'], 'UTC'), 'TR');
    assert.equal(suggestRegion(['en', 'de-AT'], 'Etc/GMT+3'), 'AT');
    assert.equal(suggestRegion([], ''), null);
    assert.equal(suggestRegion(['es-419'], 'Mars/Olympus'), null);
});

const links = {
    privacy: 'https://x.test/privacy',
    terms: 'https://x.test/terms',
    kvkk: 'https://x.test/kvkk',
};

test('people in Türkiye also see the KVKK disclosure', () => {
    const tr = legalLinksFor('TR', links).map((l) => l.kind);
    assert.deepEqual(tr, ['terms', 'privacy', 'kvkk']);
    const de = legalLinksFor('DE', links).map((l) => l.kind);
    assert.deepEqual(de, ['terms', 'privacy']);
    assert.deepEqual(
        legalLinksFor(null, links).map((l) => l.kind),
        ['terms', 'privacy'],
    );
    // Without an address the link is left out.
    assert.deepEqual(
        legalLinksFor('TR', { privacy: 'p', terms: 't' }).map((l) => l.kind),
        ['terms', 'privacy'],
    );
});

test('a region suggests the language and time zone of the panel', () => {
    assert.deepEqual(regionDefaults('TR'), {
        locale: 'tr',
        timezone: 'Europe/Istanbul',
    });
    assert.deepEqual(regionDefaults('DE'), {
        locale: 'de',
        timezone: 'Europe/Berlin',
    });
    assert.deepEqual(regionDefaults('US'), { locale: 'en', timezone: 'UTC' });
});
