import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSlateEditor } from 'platejs';
import {
    BaseBasicBlocksPlugin,
    BaseBasicMarksPlugin,
} from '@platejs/basic-nodes';
import { BaseIndentPlugin } from '@platejs/indent';
import { BaseListPlugin } from '@platejs/list';
import { BaseLinkPlugin } from '@platejs/link';
import { BaseCodeBlockPlugin } from '@platejs/code-block';
import { BaseTablePlugin } from '@platejs/table';
import { MarkdownPlugin } from '@platejs/markdown';
import remarkGfm from 'remark-gfm';
import { parseMarkdown } from '../../lib/markdown.ts';
import { createRoom, guardPlugin } from './guard.ts';
import {
    cleanMarkdown,
    plainMarkdown,
    readPlain,
    sanitizeNodes,
} from './markdown-io.ts';

// The same Markdown setup as the editor, on the headless (base) plugins.
const blocks = ['p', 'h1', 'h2', 'h3', 'blockquote', 'code_block'];
const make = (...extra: ReturnType<typeof guardPlugin>[]) =>
    createSlateEditor({
        plugins: [
            BaseBasicBlocksPlugin,
            BaseBasicMarksPlugin,
            BaseIndentPlugin.configure({ inject: { targetPlugins: blocks } }),
            BaseListPlugin.configure({ inject: { targetPlugins: blocks } }),
            BaseLinkPlugin,
            BaseCodeBlockPlugin,
            BaseTablePlugin,
            MarkdownPlugin.configure({
                options: {
                    remarkPlugins: [remarkGfm],
                    remarkStringifyOptions: {
                        bullet: '-',
                        emphasis: '_',
                        rule: '-',
                        fences: true,
                    },
                },
            }),
            ...extra,
        ],
    });
const editor = make();

type N = Parameters<typeof sanitizeNodes>[0];

const roundTrip = (md: string, allowImages = false) => {
    const nodes = sanitizeNodes(
        editor.api.markdown.deserialize(md) as unknown as N,
        { allowImages },
    );
    editor.tf.setValue(nodes as never);
    return cleanMarkdown(
        editor.api.markdown.serialize({ preserveEmptyParagraphs: false }),
    );
};

test('editor markdown round trip keeps what the renderer shows', () => {
    const md = [
        '# Başlık',
        '',
        'Metin **kalın** _eğik_ ~~çizik~~ `kod` [link](https://messora.tech)',
        '',
        '- bir',
        '  - iç',
        '- iki',
        '',
        '1. a',
        '2. b',
        '',
        '- [ ] yapılacak',
        '- [x] bitti',
        '',
        '> alıntı',
        '',
        '```',
        'kod',
        '```',
        '',
        '---',
        '',
        '| a | b |',
        '| - | - |',
        '| 1 | 2 |',
    ].join('\n');
    const out = roundTrip(md);
    assert.equal(out, md);
    assert.deepEqual(
        parseMarkdown(out).map((b) => b.t),
        ['h', 'p', 'ul', 'ol', 'ul', 'quote', 'pre', 'hr', 'table'],
    );
});

test('unsafe links lose the link, raw html becomes escaped text', () => {
    assert.equal(
        roundTrip('[tıkla](javascript:alert(1)) <script>x</script>'),
        'tıkla \\<script>x\\</script>',
    );
});

test('images: only https and only when allowed', () => {
    assert.equal(
        roundTrip('![logo](https://cdn.messora.tech/l.png)'),
        '[logo](https://cdn.messora.tech/l.png)',
    );
    assert.equal(
        roundTrip('![logo](https://cdn.messora.tech/l.png)', true),
        '![logo](https://cdn.messora.tech/l.png)',
    );
    assert.equal(roundTrip('![x](javascript:alert(1))', true), 'x');
});

test('clean markdown drops empty-paragraph markers and extra blank lines', () => {
    assert.equal(cleanMarkdown('a\n\n​\n\n\n\nb  \n'), 'a\n\nb');
    assert.equal(cleanMarkdown('​\n'), '');
});

test('guard: multi-line text typed at once is read as Markdown', () => {
    const e = make(guardPlugin(createRoom(), false));
    e.tf.setValue([{ type: 'p', children: [{ text: '' }] }]);
    e.tf.select({ path: [0, 0], offset: 0 });
    e.tf.insertText('The **November** report\n\n1. Open\n2. Report');
    assert.equal(
        cleanMarkdown(e.api.markdown.serialize()),
        'The **November** report\n\n1. Open\n2. Report',
    );
});

test('guard: unsafe links and images are neutralised in the editor', () => {
    const e = make(guardPlugin(createRoom(), false));
    e.tf.setValue([{ type: 'p', children: [{ text: '' }] }]);
    e.tf.select({ path: [0, 0], offset: 0 });
    e.tf.insertFragment(
        e.api.markdown.deserialize(
            '[x](javascript:alert(1)) <b>y</b>\n\n![logo](https://cdn.x/l.png)',
        ),
    );
    assert.equal(
        cleanMarkdown(e.api.markdown.serialize()),
        'x \\<b>y\\</b>\n\n[logo](https://cdn.x/l.png)',
    );
});

test('guard: typing stops at the length limit', () => {
    const room = createRoom();
    const e = make(guardPlugin(room, false));
    e.tf.setValue([{ type: 'p', children: [{ text: 'ab' }] }]);
    e.tf.select({ path: [0, 0], offset: 2 });
    room.set(1);
    e.tf.insertText('cd');
    e.tf.insertText('c');
    room.set(0);
    e.tf.insertText('d');
    e.tf.insertBreak();
    assert.equal(cleanMarkdown(e.api.markdown.serialize()), 'abc');
});

test('instructions keep the text an AI reads as it was written', () => {
    const same = [
        'Sen {{company_name}} asistanısın.\nKısa yaz.',
        '<rules>\nFiyat verme\n</rules>',
        '<kimlik>\n\n# Rol\n\nSen asistansın\n\n</kimlik>',
        'Ürün [stok] ve [KVKK], order_id sor, 5 * 3 * 2',
        '<!-- not -->\nmetin',
        '```json\n{"a": "\\<b>", "c": "x\\\\"}\n```',
        'Kod `\\<b>` kalsın',
        '[Messora](https://messora.tech) bağlantısı',
        '- bir\n- iki\n\n1. a\n2. b',
    ];
    for (const md of same)
        assert.equal(plainMarkdown(roundTrip(readPlain(md))), md);
    // What would become a list or a link keeps its escape.
    assert.equal(plainMarkdown('\\* yıldız'), '\\* yıldız');
    assert.equal(plainMarkdown('\\[a]\\(b)'), '[a]\\(b)');
    assert.equal(plainMarkdown('\\[a](b)'), '\\[a](b)');
});
