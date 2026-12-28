import type { Schemas } from '@/api/client';
import {
    browseTemplates,
    exampleText,
    facet,
    recentOf,
} from '@/features/templates/browse';
import { rejectionText } from '@/features/templates/labels';
import { languageName, searchLanguages } from '@/features/templates/languages';
import {
    emptyValues,
    fieldOf,
    fieldToken,
    issuesOf,
    paramsFromValues,
    resolvePieces,
    sampleValue,
    shapeOf,
} from '@/features/templates/params';
import {
    mergeRecent,
    parseRecentTemplates,
    RECENT_MAX,
} from '@/features/templates/recent';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

type Template = Schemas['Template'];

const tpl = (patch: Partial<Template> = {}): Template => ({
    id: 't1',
    account_id: 'a1',
    account_name: 'Acme',
    name: 'winter_sale',
    language: 'tr',
    category: 'MARKETING',
    status: 'APPROVED',
    parameter_format: 'POSITIONAL',
    rejected_reason: '',
    components: [
        {
            type: 'BODY',
            text: 'Merhaba {{1}}, {{2}} indirim',
            example: { body_text: [['Ayşe', '%20']] },
        },
    ],
    ...patch,
});

const withButtons = tpl({
    components: [
        { type: 'HEADER', format: 'TEXT', text: 'Sipariş {{1}}' },
        { type: 'BODY', text: 'Merhaba {{1}}' },
        {
            type: 'BUTTONS',
            buttons: [
                { type: 'QUICK_REPLY', text: 'Tamam' },
                {
                    type: 'URL',
                    text: 'Takip',
                    url: 'https://example.com/{{1}}',
                },
            ],
        },
    ],
});

describe('values of a campaign', () => {
    it('keeps buttons at their position, as the API reads them', () => {
        const shape = shapeOf(withButtons);
        expect(shape.urlButtons).toEqual([1]);
        const v = emptyValues();
        v.header = { 1: '42' };
        v.body = { 1: '{{first_name}}' };
        v.buttons = { 1: '{{var1}}' };
        expect(paramsFromValues(v, shape)).toEqual({
            header: ['42'],
            body: ['{{first_name}}'],
            buttons: ['', '{{var1}}'],
        });
    });

    it('sends only the fallbacks of fields that are used', () => {
        const v = emptyValues();
        v.body = { 1: '{{first_name}}', 2: '%20' };
        v.fallback = { first_name: 'müşterimiz', city: 'İzmir', var1: ' ' };
        expect(paramsFromValues(v, shapeOf(tpl()))).toEqual({
            body: ['{{first_name}}', '%20'],
            fallback: { first_name: 'müşterimiz' },
        });
    });

    it('names every gap that would stop the sending', () => {
        const media = tpl({
            components: [
                { type: 'HEADER', format: 'IMAGE' },
                { type: 'BODY', text: 'Merhaba {{1}}' },
            ],
        });
        const v = emptyValues();
        expect(issuesOf(v, shapeOf(media))).toEqual([
            { kind: 'media' },
            { kind: 'value', slot: 'body:1' },
        ]);
        v.media = { type: 'image', asset_id: 'x' };
        v.body = { 1: 'Ayşe' };
        expect(issuesOf(v, shapeOf(media))).toEqual([]);
        // A file of another kind does not count.
        v.media = { type: 'video', asset_id: 'x' };
        expect(issuesOf(v, shapeOf(media))).toEqual([{ kind: 'media' }]);
    });

    it('resolves a value for a real contact, or with the fallback', () => {
        const contact = {
            name: 'Ayşe Yılmaz',
            email: null,
            attributes: { city: 'İzmir' },
        };
        expect(sampleValue('first_name', contact)).toBe('Ayşe');
        expect(sampleValue('attr:city', contact)).toBe('İzmir');
        expect(
            resolvePieces('Merhaba {{first_name}}', contact, undefined),
        ).toEqual([
            { text: 'Merhaba ' },
            { field: 'first_name', value: 'Ayşe' },
        ]);
        expect(resolvePieces('{{email}}', contact, { email: 'yok' })).toEqual([
            { field: 'email', value: 'yok', fallback: true },
        ]);
        // Nothing and no fallback: this contact would be skipped.
        expect(resolvePieces('{{email}}', contact, {})).toEqual([
            { field: 'email' },
        ]);
    });

    it('knows a value that is exactly one field', () => {
        expect(fieldOf(fieldToken('attr:city'))).toBe('attr:city');
        expect(fieldOf('Hi {{name}}')).toBeUndefined();
    });
});

describe('choosing a template', () => {
    const list = [
        tpl(),
        tpl({ id: 't2', name: 'order_ready', category: 'UTILITY' }),
        tpl({ id: 't3', name: 'welcome', language: 'de', status: 'REJECTED' }),
        tpl({
            id: 't4',
            name: 'izmir_store',
            components: [{ type: 'BODY', text: 'İzmir mağazamız açıldı' }],
        }),
    ];
    const ids = (f: Parameters<typeof browseTemplates>[1]) =>
        browseTemplates(list, f).map((x) => x.id);

    it('searches names, languages and texts', () => {
        expect(ids({ q: 'ORDER' })).toEqual(['t2']);
        expect(ids({ q: 'winter sale' })).toEqual(['t1']);
        expect(ids({ q: 'deutsch' })).toEqual(['t3']);
        // Turkish letters and accents do not matter.
        expect(ids({ q: 'izmir magaza' })).toEqual(['t4']);
    });

    it('filters by status, category and language', () => {
        expect(ids({ q: '', status: 'REJECTED' })).toEqual(['t3']);
        expect(ids({ q: '', category: 'UTILITY' })).toEqual(['t2']);
        expect(ids({ q: '', language: 'de' })).toEqual(['t3']);
        expect(facet(list, (x) => x.language)).toEqual(['tr', 'de']);
    });

    it('filters by tag', () => {
        const season = { id: 'g1', name: 'Season', color: 'amber' };
        const tagged = [{ ...list[0]!, tags: [season] }, ...list.slice(1)];
        const of = (tag: string) =>
            browseTemplates(tagged, { q: '', tag }).map((x) => x.id);
        expect(of('g1')).toEqual(['t1']);
        expect(of('g2')).toEqual([]);
    });

    it('puts the recently used ones in order and drops deleted ones', () => {
        const recent = mergeRecent(
            ['order_ready|tr', 'gone|tr'],
            ['winter_sale|tr', 'order_ready|tr'],
        );
        expect(recentOf(list, recent).map((x) => x.id)).toEqual(['t2', 't1']);
        expect(
            mergeRecent(Array.from({ length: 20 }, (_, i) => `x${i}`)),
        ).toHaveLength(RECENT_MAX);
        expect(parseRecentTemplates('{"a":1}')).toEqual([]);
        expect(parseRecentTemplates('broken')).toEqual([]);
        expect(parseRecentTemplates('["a|tr",1]')).toEqual(['a|tr']);
    });

    it('previews with the examples given to Meta', () => {
        expect(exampleText(tpl()).body).toEqual({ 1: 'Ayşe', 2: '%20' });
    });

    it('names languages and finds them', () => {
        expect(languageName('tr')).toBe('Türkçe');
        expect(languageName('xx')).toBe('xx');
        expect(searchLanguages('turkce').map((x) => x.code)).toEqual(['tr']);
        expect(searchLanguages('pt_').map((x) => x.code)).toContain('pt_BR');
    });

    it('explains Meta’s rejection in the person’s language', () => {
        const t = createTranslator(dictionaries.tr, 'tr');
        expect(rejectionText(t, 'INVALID_FORMAT')).toMatch(/Biçim geçersiz/);
        expect(rejectionText(t, 'SOMETHING_NEW')).toBe('SOMETHING_NEW');
    });
});
