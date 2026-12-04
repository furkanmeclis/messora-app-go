import {
    applyFormat,
    continueList,
    parseInline,
    parseMarkdown,
    plainText,
    safeHref,
} from '@/ui/markdown/markdown';

describe('toolbar', () => {
    test('bold wraps the selection and keeps it selected', () => {
        const r = applyFormat('say hello now', { start: 4, end: 9 }, 'bold');
        expect(r.text).toBe('say **hello** now');
        expect(r.selection).toEqual({ start: 6, end: 11 });
    });

    test('bold again unwraps', () => {
        const r = applyFormat(
            'say **hello** now',
            { start: 6, end: 11 },
            'bold',
        );
        expect(r.text).toBe('say hello now');
        expect(r.selection).toEqual({ start: 4, end: 9 });
    });

    test('italic with no selection puts the cursor between the marks', () => {
        const r = applyFormat('ab', { start: 1, end: 1 }, 'italic');
        expect(r.text).toBe('a__b');
        expect(r.selection).toEqual({ start: 2, end: 2 });
    });

    test('inline code, and a fenced block for several lines', () => {
        expect(applyFormat('run npm', { start: 4, end: 7 }, 'code').text).toBe(
            'run `npm`',
        );
        expect(applyFormat('a\nb', { start: 0, end: 3 }, 'code').text).toBe(
            '```\na\nb\n```',
        );
    });

    test('link wraps the label and selects the URL to type over', () => {
        const r = applyFormat('see docs', { start: 4, end: 8 }, 'link');
        expect(r.text).toBe('see [docs](https://)');
        expect(r.text.slice(r.selection.start, r.selection.end)).toBe(
            'https://',
        );
        const empty = applyFormat('', { start: 0, end: 0 }, 'link');
        expect(empty.text).toBe('[](https://)');
        expect(empty.selection).toEqual({ start: 1, end: 1 });
    });

    test('lists prefix every selected line and toggle off', () => {
        const text = 'one\ntwo\nthree';
        const bullets = applyFormat(text, { start: 0, end: 7 }, 'bullet');
        expect(bullets.text).toBe('- one\n- two\nthree');
        const off = applyFormat(bullets.text, { start: 0, end: 11 }, 'bullet');
        expect(off.text).toBe(text);
        expect(
            applyFormat(text, { start: 0, end: text.length }, 'numbered').text,
        ).toBe('1. one\n2. two\n3. three');
        // A bullet line becomes numbered, not "1. - one".
        expect(
            applyFormat('- one', { start: 2, end: 2 }, 'numbered').text,
        ).toBe('1. one');
    });

    test('quote prefixes the line the cursor is on', () => {
        expect(applyFormat('a\nb\nc', { start: 2, end: 2 }, 'quote').text).toBe(
            'a\n> b\nc',
        );
    });

    test('a selection past the end is clamped', () => {
        expect(applyFormat('hi', { start: 0, end: 99 }, 'bold').text).toBe(
            '**hi**',
        );
    });
});

describe('parser', () => {
    test('inline marks', () => {
        expect(parseInline('a **b** _c_ `d` [e](https://x.y)')).toEqual([
            { type: 'text', text: 'a ' },
            { type: 'bold', children: [{ type: 'text', text: 'b' }] },
            { type: 'text', text: ' ' },
            { type: 'italic', children: [{ type: 'text', text: 'c' }] },
            { type: 'text', text: ' ' },
            { type: 'code', text: 'd' },
            { type: 'text', text: ' ' },
            {
                type: 'link',
                href: 'https://x.y',
                children: [{ type: 'text', text: 'e' }],
            },
        ]);
    });

    test('unsafe links stay text', () => {
        expect(parseInline('[x](javascript:alert(1))')[0]).toMatchObject({
            type: 'text',
        });
        expect(safeHref('mailto:a@b.c')).toBe('mailto:a@b.c');
        expect(safeHref('file:///etc')).toBeNull();
    });

    test('blocks', () => {
        const md =
            '# Title\n\nline one\nline two\n\n- a\n- b\n\n1. x\n2. y\n\n> quoted\n\n```\ncode **not bold**\n```';
        const blocks = parseMarkdown(md);
        expect(blocks.map((b) => b.type)).toEqual([
            'heading',
            'paragraph',
            'list',
            'list',
            'quote',
            'code',
        ]);
        expect(blocks[2]).toMatchObject({ ordered: false });
        expect(blocks[3]).toMatchObject({ ordered: true });
        expect(blocks[5]).toEqual({ type: 'code', text: 'code **not bold**' });
    });

    test('what models write: code in bold, names, nesting and tables', () => {
        expect(parseInline('**`order_update`** ok')[0]).toEqual({
            type: 'bold',
            children: [{ type: 'code', text: 'order_update' }],
        });
        expect(parseInline('order_update_tr and 2 * 3 * 4')).toEqual([
            { type: 'text', text: 'order_update_tr and 2 * 3 * 4' },
        ]);
        const blocks = parseMarkdown(
            '1. one\n   - inner\n2. two\n1. three\n---\n| a | b |\n|---|:-:|\n| **1** | 2 |\nend',
        );
        expect(blocks.map((b) => b.type)).toEqual([
            'list',
            'list',
            'list',
            'rule',
            'table',
            'paragraph',
        ]);
        expect(blocks[1]).toMatchObject({ marks: [{ depth: 1 }] });
        expect(blocks[2]).toMatchObject({
            marks: [{ number: 2 }, { number: 3 }],
        });
        expect((blocks[4] as { rows: unknown[][] }).rows[1]).toEqual([
            [{ type: 'bold', children: [{ type: 'text', text: '1' }] }],
            [{ type: 'text', text: '2' }],
        ]);
    });

    test('plain text for previews', () => {
        expect(plainText('**Hi** _there_\n\n- a\n- b')).toBe('Hi there a, b');
    });
});

describe('Enter in a list', () => {
    const enter = (before: string, at = before.length) =>
        continueList(before, `${before.slice(0, at)}\n${before.slice(at)}`);

    test('starts the next item', () => {
        expect(enter('- milk')?.text).toBe('- milk\n- ');
        expect(enter('9. nine')?.text).toBe('9. nine\n10. ');
        expect(enter('- one\n- two', 5)?.text).toBe('- one\n- \n- two');
    });

    test('ends the list on an empty item', () => {
        expect(enter('- milk\n- ')).toEqual({
            text: '- milk\n',
            selection: { start: 7, end: 7 },
        });
    });

    test('leaves other changes alone', () => {
        expect(enter('plain text')).toBeNull();
        expect(continueList('- a', '- ab')).toBeNull();
        expect(continueList('- a', '')).toBeNull();
    });
});

test('heading marks the line and takes the mark away again', () => {
    const on = applyFormat('Rules', { start: 2, end: 2 }, 'heading');
    expect(on.text).toBe('## Rules');
    expect(applyFormat(on.text, on.selection, 'heading').text).toBe('Rules');
});
