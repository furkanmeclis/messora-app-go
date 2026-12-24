import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    addDays,
    change,
    conversionsQuery,
    countingSince,
    dayIn,
    duration,
    exportQuery,
    exportState,
    pixelErrors,
    pixelRequest,
    preset,
    rangeQuery,
    reasonKey,
    shortUrl,
    tagSetup,
    type PixelForm,
} from './google.ts';

const form: PixelForm = {
    template: 'google_ads',
    pixelId: ' AW-123456789 ',
    event: 'generate_lead',
    label: 'abcDEF_123',
    value: '',
    currency: 'TRY',
    pixelEvent: '',
    name: '',
};

test('rangeQuery keeps only real dates', () => {
    assert.equal(rangeQuery({}), '');
    assert.equal(
        rangeQuery({ from: '2026-11-01', to: '2026-11-30' }),
        '?from=2026-11-01&to=2026-11-30',
    );
    assert.equal(rangeQuery({ from: '1&refresh=true', to: '2026-1-1' }), '');
});

test('days are counted in the given zone', () => {
    const night = new Date('2026-12-02T22:30:00Z');
    assert.equal(dayIn('Europe/Istanbul', night), '2026-12-03');
    assert.equal(dayIn('America/Los_Angeles', night), '2026-12-02');
    assert.equal(addDays('2026-03-01', -1), '2026-02-28');
    assert.deepEqual(preset('2026-12-03', 28), {
        from: '2026-11-06',
        to: '2026-12-03',
    });
});

test('change has no value without an earlier figure', () => {
    assert.equal(change(5, 0), null);
    assert.equal(change(15, 10), 0.5);
    assert.equal(change(0, 10), -1);
});

test('duration and shortUrl', () => {
    assert.equal(duration(94.5), '1:35');
    assert.equal(duration(5), '0:05');
    assert.equal(duration(3661), '1:01:01');
    const site = 'sc-domain:example.com';
    assert.equal(shortUrl('https://example.com', site), '/');
    assert.equal(shortUrl('https://example.com/a%C5%9F?x=1', site), '/aş?x=1');
    assert.equal(
        shortUrl('https://www.example.com/', site),
        'www.example.com/',
    );
    assert.equal(shortUrl('http://example.com/', site), 'http://example.com/');
    assert.equal(
        shortUrl('https://example.com/blog/a', 'https://example.com/blog/'),
        '/blog/a',
    );
    assert.equal(shortUrl('not a url', site), 'not a url');
});

test('reasonKey knows Google’s words in any punctuation', () => {
    assert.equal(reasonKey('Submitted and indexed'), 'indexed');
    assert.equal(reasonKey('Excluded by ‘noindex’ tag'), 'noindex');
    assert.equal(reasonKey('Discovered - currently not indexed'), 'discovered');
    assert.equal(reasonKey('Something new'), null);
    assert.equal(reasonKey(undefined), null);
});

test('pixelErrors checks what the template needs', () => {
    assert.deepEqual(pixelErrors(form), {});
    assert.deepEqual(pixelErrors({ ...form, label: '', event: '' }), {
        event: 'required',
        label: 'required',
    });
    assert.deepEqual(pixelErrors({ ...form, value: '1,5' }), {
        value: 'format',
    });
    const meta: PixelForm = {
        ...form,
        template: 'meta_pixel',
        pixelId: "1');alert(1)",
        label: '',
        event: '',
    };
    assert.deepEqual(pixelErrors(meta), { pixelId: 'format' });
    // LinkedIn needs its conversion's number once there is an event.
    const li: PixelForm = { ...meta, template: 'linkedin', pixelId: '1234567' };
    assert.deepEqual(pixelErrors(li), {});
    assert.deepEqual(pixelErrors({ ...li, event: 'generate_lead' }), {
        pixelEvent: 'required',
    });
});

test('pixelRequest sends only what the template uses', () => {
    assert.deepEqual(pixelRequest('2', { ...form, pixelEvent: 'Lead' }), {
        workspace_id: '2',
        template: 'google_ads',
        pixel_id: 'AW-123456789',
        event_name: 'generate_lead',
        conversion_label: 'abcDEF_123',
    });
    assert.deepEqual(
        pixelRequest('2', { ...form, template: 'ga4', pixelId: 'G-ABC1234' }),
        { workspace_id: '2', template: 'ga4', pixel_id: 'G-ABC1234' },
    );
});

test('the conversions page and its download take only known values', () => {
    const days = { from: '2026-11-01', to: '2026-11-30' };
    assert.equal(conversionsQuery({}), '');
    assert.equal(conversionsQuery({ touch: 'first' }), '?touch=first');
    assert.equal(
        conversionsQuery({ ...days, touch: 'x' }),
        '?from=2026-11-01&to=2026-11-30',
    );
    assert.equal(
        exportQuery({ ...days, kind: 'signups' }),
        '?from=2026-11-01&to=2026-11-30&kind=signups',
    );
    assert.equal(
        exportQuery({ from: 'x', kind: '&evil=1' }),
        '?kind=first_payments',
    );
});

test('a property that counts since lately starts its chart there', () => {
    const days = (n: number, from: number) =>
        Array.from({ length: n }, (_, i) => ({
            date: addDays('2026-11-07', i),
            visitors: i >= from ? 3 : 0,
            page_views: i >= from ? 9 : 0,
        }));
    const none = { visitors: 0, page_views: 0 };
    const late = countingSince(days(28, 26), none);
    assert.equal(late.since, '2026-12-03');
    assert.equal(late.counted, 2);
    assert.equal(late.shown.length, 7);
    assert.equal(countingSince(days(28, 10), none).shown.length, 18);
    // Counted before the range, from its first day, or not at all.
    assert.equal(
        countingSince(days(28, 26), { visitors: 1, page_views: 1 }).since,
        null,
    );
    assert.equal(countingSince(days(28, 0), none).since, null);
    assert.equal(countingSince(days(28, 28), none).since, null);
});

test('exportState: the switch closes the download', () => {
    assert.equal(exportState(false, 3), 'off');
    assert.equal(exportState(false, 0), 'off');
    assert.equal(exportState(true, 0), 'empty');
    assert.equal(exportState(true, 3), 'ready');
});

test('the tag setup: a tag that can run, published, and the blocked ones', () => {
    const tag = (name: string, type: string, more = {}) => ({
        id: name,
        name,
        type,
        url: '',
        paused: false,
        triggers: [],
        change: 'none' as const,
        ...more,
    });
    const setup = (tags: ReturnType<typeof tag>[], more = {}) =>
        tagSetup({
            tags,
            changes: [],
            conflicts: 0,
            live_version: { id: '1', name: '' },
            ...more,
        });
    assert.deepEqual(setup([]), {
        hasTag: false,
        published: false,
        blocked: [],
    });
    // The website runs its own GA4 tag: the container's does nothing there.
    assert.deepEqual(setup([tag('GA4', 'gaawe')]), {
        hasTag: false,
        published: false,
        blocked: ['GA4'],
    });
    assert.equal(setup([tag('Meta', 'html')]).published, true);
    assert.equal(setup([tag('Meta', 'html', { paused: true })]).hasTag, false);
    assert.equal(
        setup([tag('Meta', 'html')], { conflicts: 1 }).published,
        false,
    );
    assert.equal(
        setup([tag('Meta', 'html')], { live_version: undefined }).published,
        false,
    );
});
