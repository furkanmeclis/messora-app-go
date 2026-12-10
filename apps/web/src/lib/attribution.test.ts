import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attributionFromRequest, parseAttribution } from './attribution.ts';

const now = new Date('2026-11-28T12:00:00Z');

test('the website’s parameters: last touch plain, first touch ft_', () => {
    const a = attributionFromRequest(
        {
            utm_source: 'meta',
            utm_medium: 'paid_social',
            lp: '/pricing',
            at: '2026-11-27T10:00:00.000Z',
            ft_source: 'google',
            ft_campaign: 'tr-search',
            ft_gclid: 'G1',
            ft_lp: '/lp/whatsapp-crm',
            ft_ref: 'www.google.com',
            ft_at: '2026-11-01T10:00:00.000Z',
            lang: 'tr',
        },
        'https://messora.tech/',
        now,
    );
    assert.deepEqual(a, {
        first_touch: {
            source: 'google',
            campaign: 'tr-search',
            gclid: 'G1',
            landing_page: '/lp/whatsapp-crm',
            referrer: 'www.google.com',
            at: '2026-11-01T10:00:00.000Z',
        },
        last_touch: {
            source: 'meta',
            medium: 'paid_social',
            landing_page: '/pricing',
            at: '2026-11-27T10:00:00.000Z',
        },
    });
});

test('one touch from the website is first and last', () => {
    const a = attributionFromRequest(
        { utm_source: 'newsletter', lp: '/blog/x', at: '2026-11-28T11:00:00Z' },
        null,
        now,
    );
    assert.deepEqual(a?.first_touch, a?.last_touch);
    assert.equal(a?.first_touch?.landing_page, '/blog/x');
});

test('an ad straight to /signup: the sign-up page is the landing page', () => {
    const a = attributionFromRequest(
        { utm_source: 'google', utm_medium: 'cpc', gclid: 'abc' },
        'https://www.google.com/',
        now,
    );
    assert.equal(a?.last_touch?.landing_page, '/signup');
    assert.equal(a?.last_touch?.referrer, 'www.google.com');
    assert.equal(a?.last_touch?.at, now.toISOString());
    assert.equal(a?.first_touch?.gclid, 'abc');
});

test('a referral without parameters; our own hosts and nothing give none', () => {
    assert.equal(
        attributionFromRequest(
            {},
            'https://news.ycombinator.com/item?id=1',
            now,
        )?.last_touch?.referrer,
        'news.ycombinator.com',
    );
    assert.equal(
        attributionFromRequest({}, 'https://messora.tech/pricing', now),
        undefined,
    );
    assert.equal(attributionFromRequest({}, null, now), undefined);
});

test('values are clipped, times outside a year dropped, paths lose the query', () => {
    const a = attributionFromRequest(
        {
            utm_source: 'x'.repeat(300),
            lp: '/pricing?secret=1#a',
            at: '2020-01-01T00:00:00Z',
        },
        null,
        now,
    );
    assert.equal(a?.last_touch?.source?.length, 100);
    assert.equal(a?.last_touch?.landing_page, '/pricing');
    assert.equal(a?.last_touch?.at, undefined);
});

test('parseAttribution keeps only known keys and drops garbage', () => {
    assert.equal(parseAttribution('not json'), undefined);
    assert.equal(parseAttribution('null'), undefined);
    assert.deepEqual(
        parseAttribution(
            JSON.stringify({
                first_touch: {
                    source: 'google',
                    evil: 'x',
                    referrer: 'https://www.bing.com/search?q=a',
                },
                other: 1,
            }),
            now,
        ),
        { first_touch: { source: 'google', referrer: 'www.bing.com' } },
    );
});

test('what the visitor allowed comes along; odd ids are dropped', () => {
    const q = {
        utm_source: 'google',
        lp: '/',
        mc: '1',
        cid: '12.34',
        sid: '5',
    };
    const a = attributionFromRequest(q, null, now);
    assert.equal(a?.marketing_consent, true);
    assert.equal(a?.ga_client_id, '12.34');
    assert.equal(a?.ga_session_id, '5');
    // The hidden field's round trip keeps it.
    assert.deepEqual(parseAttribution(JSON.stringify(a), now), a);

    const odd = attributionFromRequest(
        { ...q, mc: 'yes', cid: 'ada@example.com' },
        null,
        now,
    );
    assert.ok(odd && !('marketing_consent' in odd));
    assert.ok(!('ga_client_id' in odd) && !('ga_session_id' in odd));
});
