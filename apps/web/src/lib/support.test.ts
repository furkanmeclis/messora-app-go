import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    allowedType,
    categoryName,
    languageFor,
    browserOS,
    formatBytes,
    isPreviewable,
    parseInline,
    parseMarkdown,
    readClientContext,
    referringPage,
    safeHref,
} from './support.ts';

test('allowed types: exact and image/*, never SVG or HTML', () => {
    const list = ['image/*', 'application/pdf'];
    assert.equal(allowedType('image/png', list), true);
    assert.equal(allowedType('IMAGE/WEBP', list), true);
    assert.equal(allowedType('application/pdf', list), true);
    assert.equal(allowedType('image/svg+xml', list), false);
    assert.equal(allowedType('text/html', ['text/html']), false);
    assert.equal(allowedType('application/zip', list), false);
    assert.equal(allowedType('', list), false);
});

test('browser and operating system match the server', () => {
    assert.deepEqual(
        browserOS(
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
        ),
        { browser: 'Chrome 142', os: 'macOS' },
    );
    assert.deepEqual(
        browserOS(
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
        ),
        { browser: 'Edge 142', os: 'Windows' },
    );
    assert.deepEqual(
        browserOS(
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
        ),
        { browser: 'Safari 18', os: 'iOS' },
    );
    assert.deepEqual(browserOS(''), { browser: '', os: '' });
});

test('file sizes', () => {
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(12 * 1024), '12 KB');
    assert.equal(formatBytes(3.4 * 1024 * 1024, 'en'), '3.4 MB');
    assert.equal(formatBytes(3.4 * 1024 * 1024, 'tr'), '3,4 MB');
});

test('the client context and the referring page', () => {
    const ctx = readClientContext(
        {
            location: { href: 'https://app.messora.tech/support/new' },
            navigator: { language: 'tr-TR' },
            screen: { width: 1920, height: 1080 },
            innerWidth: 1440,
            innerHeight: 900,
        },
        'https://app.messora.tech/campaigns/1',
    );
    assert.equal(ctx.page_url, 'https://app.messora.tech/campaigns/1');
    assert.equal(ctx.screen, '1920x1080');
    assert.equal(ctx.viewport, '1440x900');
    assert.equal(ctx.locale, 'tr-TR');
    const origin = 'https://app.messora.tech';
    assert.equal(
        referringPage('/inbox?c=1', origin),
        'https://app.messora.tech/inbox?c=1',
    );
    assert.equal(referringPage('https://evil.example/x', origin), '');
    assert.equal(referringPage(null, origin), '');
});

test('links: only http(s) and mailto', () => {
    assert.equal(safeHref('https://messora.tech'), 'https://messora.tech');
    assert.equal(
        safeHref('mailto:destek@messora.tech'),
        'mailto:destek@messora.tech',
    );
    assert.equal(safeHref('javascript:alert(1)'), null);
    assert.equal(safeHref('data:text/html,x'), null);
    assert.deepEqual(parseInline('[tıkla](javascript:alert)'), [
        { t: 'text', v: 'tıkla' },
    ]);
});

test('inline markdown', () => {
    assert.deepEqual(parseInline('**kalın** ve *eğik* `kod`'), [
        { t: 'strong', c: [{ t: 'text', v: 'kalın' }] },
        { t: 'text', v: ' ve ' },
        { t: 'em', c: [{ t: 'text', v: 'eğik' }] },
        { t: 'text', v: ' ' },
        { t: 'code', v: 'kod' },
    ]);
    assert.deepEqual(parseInline('bkz. https://messora.tech/help.'), [
        { t: 'text', v: 'bkz. ' },
        {
            t: 'link',
            href: 'https://messora.tech/help',
            c: [{ t: 'text', v: 'https://messora.tech/help' }],
        },
        { t: 'text', v: '.' },
    ]);
    // HTML is text, never markup.
    assert.deepEqual(parseInline('<img src=x onerror=alert(1)>'), [
        { t: 'text', v: '<img src=x onerror=alert(1)>' },
    ]);
});

test('block markdown', () => {
    const b = parseMarkdown(
        '## Adımlar\n\n1. Aç\n2. Kaydet\n\n- bir\n- iki\n\n> alıntı\n\n```\nkod satırı\n```\nson',
    );
    assert.deepEqual(
        b.map((x) => x.t),
        ['h', 'ol', 'ul', 'quote', 'pre', 'p'],
    );
    const ol = b[1];
    assert.equal(ol?.t === 'ol' && ol.items.length, 2);
    const pre = b[4];
    assert.equal(pre?.t === 'pre' && pre.v, 'kod satırı');
});

test('texts follow the reader’s language, then English, then Turkish', () => {
    assert.equal(languageFor({ tr: 'T', en: 'E', de: 'D' }, 'de'), 'de');
    assert.equal(languageFor({ tr: 'T', en: 'E', de: ' ' }, 'de'), 'en');
    assert.equal(languageFor({ tr: 'T', en: '' }, 'fr'), 'tr');
    assert.equal(languageFor({ en: 'E' }, 'tr'), 'en');
    assert.equal(languageFor({}, 'tr'), null);
    const bug = { key: 'bug', label_tr: 'Hata', label_en: 'Bug', active: true };
    assert.equal(categoryName(bug, 'es'), 'Bug');
    assert.equal(categoryName({ ...bug, label_es: 'Error' }, 'es'), 'Error');
    assert.equal(categoryName(bug, 'tr'), 'Hata');
});

test('only pictures the browser shows open in the preview', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
        assert.equal(isPreviewable(type), true, type);
    for (const type of ['image/svg+xml', 'application/pdf', 'text/html', ''])
        assert.equal(isPreviewable(type), false, type);
});
