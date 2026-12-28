import { ApiError } from '@/api/client';
import type { Template, TemplateUsage } from '@/features/templates/api';
import {
    blockedText,
    editableHere,
    editDraft,
    editProblem,
    editsLeft,
    isChanged,
    updateRequest,
    usersOf,
    variablesChanged,
} from '@/features/templates/edit';
import {
    categoryNews,
    codeWords,
    statusLines,
    timelineText,
} from '@/features/templates/insight';
import { notificationLook } from '@/features/notifications/center';
import { categoryLabel, kindLabel } from '@/features/notifications/model';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));

const t = createTranslator(dictionaries.en, 'en');
const when = (iso: string) => `<${iso}>`;
const HANDLE = 'https://example.com/media/header.jpg';

const template = (extra: Partial<Template> = {}): Template => ({
    id: 't1',
    account_id: 'a1',
    name: 'winter_sale',
    language: 'en_US',
    category: 'MARKETING',
    status: 'APPROVED',
    parameter_format: 'POSITIONAL',
    rejected_reason: 'NONE',
    components: [
        {
            type: 'HEADER',
            format: 'IMAGE',
            example: { header_handle: [HANDLE] },
        },
        {
            type: 'BODY',
            text: 'Hi {{1}}, the sale is on',
            example: { body_text: [['Anna']] },
        },
        {
            type: 'BUTTONS',
            buttons: [
                { type: 'QUICK_REPLY', text: 'Thanks' },
                { type: 'COPY_CODE', text: 'Copy code', example: ['WINTER'] },
            ],
        },
    ],
    ...extra,
});

const usage = (extra: Partial<TemplateUsage> = {}): TemplateUsage => ({
    automation_count: 0,
    automations: [],
    campaign_count: 0,
    campaigns: [],
    customer_messages: false,
    offers: [],
    edit: {
        allowed: true,
        category_locked: true,
        limited: true,
        left_24h: 1,
        left_30d: 9,
    },
    ...extra,
});

describe('editing a submitted template', () => {
    it('sends every component, the media example as its address', () => {
        const d = editDraft(template());
        const next = { ...d, body: 'Hi {{1}}, the sale ends today' };
        expect(updateRequest(next, { category_locked: true })).toEqual({
            parameter_format: 'POSITIONAL',
            components: [
                {
                    type: 'HEADER',
                    format: 'IMAGE',
                    example: { header_handle: [HANDLE] },
                },
                {
                    type: 'BODY',
                    text: 'Hi {{1}}, the sale ends today',
                    example: { body_text: [['Anna']] },
                },
                {
                    type: 'BUTTONS',
                    buttons: [
                        { type: 'QUICK_REPLY', text: 'Thanks' },
                        { type: 'COPY_CODE', example: 'WINTER' },
                    ],
                },
            ],
        });
        expect(updateRequest(d, { category_locked: false }).category).toBe(
            'MARKETING',
        );
        expect(isChanged(d, d)).toBe(false);
        expect(isChanged(d, next)).toBe(true);
    });

    it('keeps the format Meta has', () => {
        expect(editDraft(template({ parameter_format: 'NAMED' })).format).toBe(
            'NAMED',
        );
    });

    it('leaves what the builder would lose to the web panel', () => {
        expect(editableHere(template())).toBe(true);
        expect(editableHere(template({ category: 'AUTHENTICATION' }))).toBe(
            false,
        );
        for (const c of [
            { type: 'CAROUSEL', cards: [{ components: [] }] },
            { type: 'SOMETHING_NEW' },
            { type: 'HEADER', format: 'LOCATION' },
            { type: 'HEADER', format: 'GIF' },
            { type: 'BUTTONS', buttons: [{ type: 'FLOW', text: 'Go' }] },
            {
                type: 'BUTTONS',
                buttons: [
                    {
                        type: 'URL',
                        text: 'Go',
                        url: 'https://example.com',
                        app_deep_link: {},
                    },
                ],
            },
        ])
            expect(
                editableHere(
                    template({
                        components: [{ type: 'BODY', text: 'x' }, c],
                    }),
                ),
            ).toBe(false);
    });

    it('knows when a sender has to give other values', () => {
        const body = (text: string) => [{ type: 'BODY', text }];
        expect(variablesChanged(body('Hi {{1}}'), body('Hello {{1}}!'))).toBe(
            false,
        );
        expect(variablesChanged(body('Hi {{1}}'), body('Hi {{1}} {{2}}'))).toBe(
            true,
        );
        expect(
            variablesChanged(body('Hi'), [
                { type: 'HEADER', format: 'IMAGE' },
                ...body('Hi'),
            ]),
        ).toBe(true);
    });

    it('says why it is not possible now', () => {
        const edit = usage().edit;
        expect(blockedText(t, edit, when)).toBeNull();
        expect(editsLeft(t, edit)).toBe(
            'Edits left at Meta: 1 in 24 hours, 9 in 30 days.',
        );
        expect(editsLeft(t, { ...edit, limited: false })).toBeNull();
        const no = { ...edit, allowed: false };
        expect(
            blockedText(
                t,
                {
                    ...no,
                    reason: 'campaign',
                    campaigns: [
                        { id: 'c1', name: 'Spring' },
                        { id: 'c2', name: 'Summer' },
                    ],
                },
                when,
            ),
        ).toContain('Spring, Summer');
        expect(
            blockedText(
                t,
                { ...no, reason: 'limit', next_at: '2026-12-30T10:00:00Z' },
                when,
            ),
        ).toContain('<2026-12-30T10:00:00Z>');
        expect(blockedText(t, { ...no, reason: 'status' }, when)).toContain(
            'Only approved',
        );
        // A reason a later server adds.
        expect(blockedText(t, { ...no, reason: 'new' }, when)).toBe(
            'This template cannot be edited here.',
        );
    });

    it('puts a refusal into words', () => {
        const e = (code: string, details = [] as never[], status = 409) =>
            new ApiError(status, code, 'English text', undefined, details);
        expect(
            editProblem(
                t,
                e('TEMPLATE_IN_CAMPAIGN', [
                    { field: 'c1', code: 'CAMPAIGN', message: 'Spring' },
                ] as never[]),
                when,
            ),
        ).toContain('Spring');
        expect(
            editProblem(
                t,
                e('TEMPLATE_EDIT_LIMIT', [
                    {
                        field: 'next_at',
                        code: 'NEXT_AT',
                        message: '2026-12-30T10:00:00Z',
                    },
                ] as never[]),
                when,
            ),
        ).toContain('<2026-12-30T10:00:00Z>');
        expect(editProblem(t, e('TEMPLATE_NOT_EDITABLE'), when)).toBe(
            'Only approved, rejected and paused templates can be edited.',
        );
        expect(editProblem(t, e('META_API_ERROR', [], 502), when)).toBe(
            'Meta did not accept the change: English text',
        );
    });

    it('names the automations and offers, or how many there are', () => {
        expect(
            usersOf(
                t,
                usage({
                    automation_count: 1,
                    automations: [{ id: 'x', name: 'Welcome', active: true }],
                    offers: [{ id: 'o', name: 'Half price' }],
                }),
            ),
        ).toBe('Welcome, Half price');
        expect(usersOf(t, usage({ automation_count: 2 }))).toBe(
            '2 automations',
        );
        expect(usersOf(t, usage())).toBe('');
    });
});

describe('what Meta reports', () => {
    it('explains a pause and a rejection', () => {
        expect(statusLines(t, template(), when)).toEqual([]);
        expect(
            statusLines(
                t,
                template({
                    status: 'PAUSED',
                    status_title: 'FIRST_PAUSE',
                    status_detail: 'Low quality',
                    disable_at: '2027-01-02T00:00:00Z',
                }),
                when,
            ),
        ).toEqual([
            'It cannot be sent for 3 hours because customers reacted badly to it.',
            'Meta says: Low quality',
            'Meta will disable it: <2027-01-02T00:00:00Z>',
        ]);
        const lines = statusLines(
            t,
            template({
                status: 'REJECTED',
                rejected_reason: 'SCAM',
                rejection_detail: 'Asks for a card number',
                rejection_recommendation: 'Remove it',
            }),
            when,
        );
        expect(lines).toHaveLength(3);
        expect(lines[2]).toBe('Meta recommends: Remove it');
    });

    it('announces a change of category and its price', () => {
        expect(categoryNews(t, template(), when)).toBeNull();
        const x = template({ category: 'UTILITY' });
        expect(
            categoryNews(
                t,
                {
                    ...x,
                    announced_category: 'MARKETING',
                    announced_category_at: '2027-01-01T00:00:00Z',
                },
                when,
            ),
        ).toMatchObject({
            announced: true,
            title: 'Meta will change the category from Utility to Marketing on <2027-01-01T00:00:00Z>.',
        });
        expect(
            categoryNews(t, template({ previous_category: 'UTILITY' }), when),
        ).toMatchObject({ announced: false });
    });

    it('tells the history and skips kinds it does not know', () => {
        const at = '2026-12-01T10:00:00Z';
        const line = (e: object) =>
            timelineText(t, { at, type: '', ...e }, when);
        expect(line({ type: 'edited', changed: ['body', 'buttons'] })).toEqual({
            title: 'Edited: text, buttons',
        });
        expect(
            line({ type: 'status', to: 'PAUSED', reason: 'SECOND_PAUSE' })
                ?.note,
        ).toContain('6 hours');
        expect(line({ type: 'status', to: 'APPROVED' })).toEqual({
            title: 'Status: Approved',
            note: undefined,
        });
        expect(line({ type: 'quality', to: 'RED' })?.title).toBe('Low quality');
        expect(line({ type: 'later' })).toBeNull();
        expect(codeWords('ORDER_STATUS')).toBe('Order status');
    });
});

test('template notifications have a text and an icon of their own', () => {
    const other = notificationLook('unknown.kind', 'unknown');
    for (const kind of [
        'template.approved',
        'template.rejected',
        'template.paused',
        'template.disabled',
        'template.quality_dropped',
        'template.category_changed',
    ]) {
        expect(kindLabel(t, kind)).not.toBe(kind);
        expect(notificationLook(kind, 'templates').icon).not.toBe(other.icon);
    }
    expect(categoryLabel(t, 'templates')).toBe('Templates');
    // A kind a later server adds takes its area's icon.
    expect(notificationLook('template.later', 'templates').icon).not.toBe(
        other.icon,
    );
});
