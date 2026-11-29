import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseInline, parseMarkdown, safeImageSrc } from './markdown.ts';

test('inline: strikethrough, escapes, entities and hard breaks', () => {
    assert.deepEqual(parseInline('~~eski~~ \\*yıldız\\* &#x20;&amp;'), [
        { t: 'del', c: [{ t: 'text', v: 'eski' }] },
        { t: 'text', v: ' *yıldız*  &' },
    ]);
    assert.deepEqual(parseInline('bir\\\niki'), [
        { t: 'text', v: 'bir' },
        { t: 'br' },
        { t: 'text', v: 'iki' },
    ]);
    // An escaped tag stays text; so does a decoded entity.
    assert.deepEqual(parseInline('\\<b>x\\</b> &lt;i&gt;'), [
        { t: 'text', v: '<b>x</b> <i>' },
    ]);
});

test('inline: underscores inside words are not emphasis', () => {
    assert.deepEqual(parseInline('snake_case_name ve _eğik_'), [
        { t: 'text', v: 'snake_case_name ve ' },
        { t: 'em', c: [{ t: 'text', v: 'eğik' }] },
    ]);
});

test('inline: links, autolinks and code spans', () => {
    assert.deepEqual(
        parseInline('<https://messora.tech> [a [b]](<https://x.io/a b>)'),
        [
            {
                t: 'link',
                href: 'https://messora.tech',
                c: [{ t: 'text', v: 'https://messora.tech' }],
            },
            { t: 'text', v: ' ' },
            {
                t: 'link',
                href: 'https://x.io/a b',
                c: [{ t: 'text', v: 'a [b]' }],
            },
        ],
    );
    assert.deepEqual(parseInline('`` a`b ``'), [{ t: 'code', v: 'a`b' }]);
});

test('xss: unsafe links, images and raw html stay inert text', () => {
    assert.deepEqual(parseInline('[x](javascript:alert\\(1\\))'), [
        { t: 'text', v: 'x' },
    ]);
    assert.deepEqual(parseInline('<javascript:alert(1)>'), [
        { t: 'text', v: '<javascript:alert(1)>' },
    ]);
    assert.deepEqual(parseInline('[x](data:text/html,<script>)'), [
        { t: 'text', v: 'x' },
    ]);
    assert.deepEqual(parseInline('<script>alert(1)</script>'), [
        { t: 'text', v: '<script>alert(1)</script>' },
    ]);
    // Images only when allowed, and only https.
    assert.deepEqual(parseInline('![logo](https://cdn.x/l.png)'), [
        {
            t: 'link',
            href: 'https://cdn.x/l.png',
            c: [{ t: 'text', v: 'logo' }],
        },
    ]);
    assert.deepEqual(
        parseInline('![logo](https://cdn.x/l.png)', { images: true }),
        [{ t: 'img', src: 'https://cdn.x/l.png', alt: 'logo' }],
    );
    assert.deepEqual(
        parseInline('![logo](http://cdn.x/l.png)', { images: true }),
        [
            {
                t: 'link',
                href: 'http://cdn.x/l.png',
                c: [{ t: 'text', v: 'logo' }],
            },
        ],
    );
    assert.deepEqual(
        parseInline('![a](javascript:alert(1))', { images: true }),
        [{ t: 'text', v: 'a' }],
    );
    assert.equal(safeImageSrc('data:image/png;base64,AAAA'), null);
    assert.equal(safeImageSrc(' https://x.io/a.png'), 'https://x.io/a.png');
});

test('blocks: task lists, nested lists, rule, table', () => {
    const b = parseMarkdown(
        [
            '- [ ] yapılacak',
            '- [x] bitti',
            '',
            '1. bir',
            '   - alt',
            '     - daha alt',
            '2. iki',
            '',
            '---',
            '',
            '| Ad | Sayı |',
            '| :- | -: |',
            '| a \\| b | 2 |',
            '',
            '> alıntı',
            '>',
            '> - liste',
        ].join('\n'),
    );
    assert.deepEqual(
        b.map((x) => x.t),
        ['ul', 'ol', 'hr', 'table', 'quote'],
    );
    const ul = b[0]!;
    assert.ok(ul.t === 'ul');
    assert.deepEqual(
        ul.items.map((i) => i.checked),
        [false, true],
    );
    const ol = b[1]!;
    assert.ok(ol.t === 'ol');
    assert.equal(ol.items.length, 2);
    const sub = ol.items[0]!.sub?.[0];
    assert.ok(sub?.t === 'ul');
    assert.equal(sub.items[0]!.sub?.[0]?.t, 'ul');
    const table = b[3]!;
    assert.ok(table.t === 'table');
    assert.deepEqual(table.align, ['left', 'right']);
    assert.deepEqual(table.rows[0]![0], [{ t: 'text', v: 'a | b' }]);
    const quote = b[4]!;
    assert.ok(quote.t === 'quote');
    assert.deepEqual(
        quote.c.map((x) => x.t),
        ['p', 'ul'],
    );
});

test('blocks: an ordered list keeps its start, fences may be longer', () => {
    const b = parseMarkdown('3. üç\n4. dört\n\n````\n```\nkod\n````\n#### h4');
    assert.ok(b[0]?.t === 'ol' && b[0].start === 3);
    assert.ok(b[1]?.t === 'pre' && b[1].v === '```\nkod');
    assert.ok(b[2]?.t === 'h' && b[2].level === 3);
});

test('blocks: html blocks are text', () => {
    const b = parseMarkdown(
        '<div onclick="x">\n<img src=x onerror=alert(1)>\n</div>',
    );
    assert.equal(b.length, 1);
    assert.ok(b[0]?.t === 'p');
    assert.ok(b[0].c.every((n) => n.t === 'text' || n.t === 'br'));
});
