import { strToU8, zipSync } from 'fflate';

import type { ApiClient } from '@/api/client';
import {
    actOf,
    approvalOf,
    blocksOf,
    isFinal,
} from '@/features/assistant/approval';
import type { Words } from '@/features/assistant/facts';
import { handOver, takeFirst } from '@/features/assistant/first-message';
import {
    firstSix,
    type AssistantPart,
    type AssistantThread,
} from '@/features/assistant/logic';
import { colorOf, threadLook } from '@/features/assistant/look';
import { durationOf, readWaiting } from '@/features/assistant/newer';
import {
    columnName,
    columnOf,
    MAX_ROWS,
    readCsv,
    readWorkbook,
} from '@/features/assistant/sheet-file';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const t = createTranslator(dictionaries.en, 'en');
const words: Words = {
    t,
    date: (x) => x,
    step: (x) => x,
    trigger: (x) => x,
};
const tool = (more: Partial<AssistantPart>): AssistantPart => ({
    type: 'tool',
    id: 'x',
    name: 'list_contacts',
    state: 'done',
    ...more,
});

describe('how a chat looks', () => {
    const thread = {
        id: 't1',
        title: 'A',
    } as unknown as AssistantThread;

    test('plain from an older server', () => {
        expect(threadLook(thread)).toMatchObject({
            hue: 'grey',
            waiting: false,
        });
        expect(threadLook(undefined).hue).toBe('grey');
    });

    test('the server’s icon, colour and waiting dot', () => {
        const look = threadLook({
            ...thread,
            icon: 'megaphone',
            color: 'orange',
            waiting: true,
        } as AssistantThread);
        expect(look.icon).not.toBe(threadLook(thread).icon);
        expect(look).toMatchObject({ hue: 'orange', waiting: true });
        // A name this version does not know, or one of every object.
        for (const icon of ['rocket', 'toString', 7])
            expect(threadLook({ ...thread, icon } as never).icon).toBe(
                threadLook(thread).icon,
            );
    });

    test('a colour by name, by hex, or grey', () => {
        expect(colorOf('#DB2777')).toBe('#DB2777');
        expect(colorOf('purple')).toBe(colorOf('violet'));
        expect(colorOf('constructor')).toBe(colorOf('grey'));
    });
});

describe('the approval card', () => {
    test('a message: to whom, the text as written, and no way back', () => {
        const a = approvalOf(
            { ...words, records: [{ id: 'c1', name: 'Sam' }] },
            tool({
                name: 'reply_to_conversation',
                write: true,
                args: { conversationId: 'c1', text: ' Hello Sam ' },
            }),
        );
        expect(a).toMatchObject({
            act: 'send',
            person: { name: 'Sam', line: '' },
            message: 'Hello Sam',
            facts: [],
        });
        expect(a.question).toContain('Sam');
        expect(isFinal(a.act)).toBe(true);
    });

    test('what is not drawn on its own stays in the list', () => {
        const a = approvalOf(
            words,
            tool({
                name: 'create_contact',
                args: { name: 'Sam', phone: '+900000000000', city: 'Izmir' },
            }),
        );
        expect(a.person).toEqual({ name: 'Sam', line: '+900000000000' });
        expect(a.facts.map((f) => f.value)).toEqual(['Izmir']);
        expect(isFinal(a.act)).toBe(false);
    });

    test('a tool this version does not know is only "run"', () => {
        expect(actOf('merge_something_new')).toBe('run');
        expect(actOf('schedule_campaign')).toBe('start');
    });
});

test('steps that follow each other share one block; changes stand alone', () => {
    const blocks = blocksOf([
        tool({ id: '1' }),
        tool({ id: '2', state: 'error' }),
        { type: 'text', text: 'Hi' },
        tool({ id: '3' }),
        tool({ id: '4', write: true, state: 'done' }),
        tool({ id: '5', state: 'pending' }),
    ]);
    expect(
        blocks.map((b) => (b.kind === 'steps' ? b.parts.length : b.key)),
    ).toEqual([2, '2', 1, '4', '5']);
});

test('a new chat shows six first questions, one of each topic', () => {
    expect(
        firstSix([
            'unread',
            'contacts',
            'templates',
            'extensions',
            'installedExtensions',
            'supportTickets',
            'supportWaiting',
            'campaigns',
        ]),
    ).toEqual([
        'unread',
        'campaigns',
        'contacts',
        'templates',
        'supportTickets',
        'extensions',
    ]);
});

test('a question handed to a new chat is given once', () => {
    handOver({ text: 'Hi', files: [] });
    expect(takeFirst()).toEqual({ text: 'Hi', files: [] });
    expect(takeFirst()).toBeNull();
});

describe('what only newer servers send', () => {
    const api = (data: unknown, ok = true) =>
        ({
            GET: async () => ({ data, response: { ok } }),
        }) as unknown as ApiClient;

    test('what waits; nothing from an older server or in another shape', async () => {
        const item = { kind: 'approval', count: 1, link: '/assistant' };
        expect(
            await readWaiting(api({ data: { items: [item, null, { a: 1 }] } })),
        ).toEqual([item]);
        expect(await readWaiting(api(undefined, false))).toEqual([]);
        expect(await readWaiting(api({ data: { items: 'x' } }))).toEqual([]);
    });

    test('how long a step took', () => {
        expect(durationOf({ duration_ms: 1200 })).toBe(1200);
        expect(durationOf({})).toBe(0);
        expect(durationOf({ duration_ms: '5' })).toBe(0);
    });
});

describe('the file preview', () => {
    const w = {
        number: (n: number) => n.toFixed(1),
        date: (d: Date, clock: boolean) =>
            d.toISOString().slice(0, clock ? 16 : 10),
    };

    test('columns', () => {
        expect(['A7', 'Z1', 'AB1'].map(columnOf)).toEqual([0, 25, 27]);
        expect([0, 25, 27].map(columnName)).toEqual(['A', 'Z', 'AB']);
    });

    test('an Excel file: words, numbers, dates, formulas, hidden sheets', () => {
        const file = zipSync({
            'xl/workbook.xml': strToU8(
                '<sheets><sheet name="A &amp; B" r:id="r1"/><sheet name="No" state="hidden" r:id="r2"/></sheets>',
            ),
            'xl/_rels/workbook.xml.rels': strToU8(
                '<Relationship Id="r1" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Target="/xl/worksheets/sheet1.xml"/>',
            ),
            'xl/sharedStrings.xml': strToU8(
                '<si><t>Na</t><t>me</t></si><si><t>&lt;b&gt;</t></si>',
            ),
            'xl/styles.xml': strToU8(
                '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs>',
            ),
            'xl/worksheets/sheet1.xml': strToU8(
                '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="A3"><v>2</v></c><c r="B3" s="1"><v>46023</v></c><c r="C3"><f>A3*2</f><v>4</v></c></row>',
            ),
        });
        const [sheet, ...rest] = readWorkbook(file, w);
        expect(rest).toEqual([]);
        expect(sheet!.name).toBe('A & B');
        expect(sheet!.rows.map((r) => r.map((c) => c.text))).toEqual([
            ['Name', '', '<b>'],
            [],
            ['2.0', '2026-01-01', '4.0'],
        ]);
        expect(sheet!.rows[2]![2]!.formula).toBe('=A3*2');
    });

    test('a CSV file: separators, quotes, and a long one is cut', () => {
        const [s] = readCsv(
            strToU8('\uFEFFname;note\r\nSam;"a;b ""c"""\n'),
            'x',
        );
        expect(s!.rows.map((r) => r.map((c) => c.text))).toEqual([
            ['name', 'note'],
            ['Sam', 'a;b "c"'],
        ]);
        expect(s!.cut).toBe(false);
        const [long] = readCsv(strToU8('a\n'.repeat(MAX_ROWS + 5)), 'x');
        expect(long!.rows).toHaveLength(MAX_ROWS);
        expect(long!.cut).toBe(true);
    });

    test('something that is not a workbook is refused, not shown', () => {
        expect(() => readWorkbook(strToU8('hello'), w)).toThrow();
    });
});
