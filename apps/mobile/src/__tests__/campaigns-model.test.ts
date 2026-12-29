import { ApiError } from '@/api/errors';
import { categoryRefusal, refusalText } from '@/features/campaigns/category';
import type { Schemas } from '@/api/client';
import {
    allowedActions,
    applyCampaignEvent,
    audienceOf,
    createBody,
    formatEta,
    isActive,
    preflightBody,
    progressOf,
    resendText,
    statusText,
    resultsOf,
    money,
    pausedReason,
    wizardProblems,
    wizardSteps,
    type WizardState,
} from '@/features/campaigns/model';
import { summarize } from '@/features/dashboard/model';
import { presets } from '@/features/campaigns/schedule';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';
import { emptyValues } from '@/features/templates/params';

const template = (
    components: Record<string, unknown>[],
    named = false,
): Schemas['Template'] => ({
    id: 'tpl1',
    account_id: 'acc1',
    name: 'winter_sale',
    language: 'tr',
    category: 'MARKETING',
    status: 'APPROVED',
    parameter_format: named ? 'NAMED' : 'POSITIONAL',
    rejected_reason: '',
    components,
});

const base = (over: Partial<WizardState> = {}): WizardState => ({
    name: ' Winter sale ',
    phoneNumberId: 'pn1',
    audienceKind: 'tag',
    audienceId: 'tag1',
    classes: [],
    template: template([{ type: 'BODY', text: 'Hi {{1}}, {{2}} off' }]),
    values: {
        ...emptyValues(),
        body: { '1': '{{first_name}}', '2': '25%' },
    },
    ...over,
});

test('progress counts handled recipients and prefers analytics counters', () => {
    const p = progressOf({
        total_recipients: 100,
        counts: {
            sent: 10,
            a_sent: 60,
            a_delivered: 50,
            a_read: 20,
            a_failed: 5,
            recipients_skipped: 5,
        },
    });
    expect(p).toMatchObject({
        total: 100,
        sent: 60,
        delivered: 50,
        read: 20,
        failed: 5,
        skipped: 5,
        done: 70,
        pending: 30,
    });
    expect(p.ratio).toBeCloseTo(0.7);
    expect(progressOf({ total_recipients: 0, counts: {} }).ratio).toBe(0);
});

describe('people waiting for a later try do not hold the progress back', () => {
    // The cases of the server's TestProgressOf; the app derives them from
    // the counters, so a server without Campaign.progress works as well.
    const base = { recipients: 1000, a_sent: 1000, failed: 20 };
    const t = createTranslator(dictionaries.en, 'en');
    test.each([
        [
            'only resends left',
            'running',
            { ...base, a_pending: 11, recipients_retry: 9, deferred: 2 },
            [989, 0, 11, 1, true],
            'Sent, resends waiting',
        ],
        [
            'resends and people still to be sent',
            'running',
            {
                ...base,
                a_pending: 111,
                recipients_retry: 11,
                recipients_pending: 90,
                pending: 10,
            },
            [889, 100, 11, 0.89, false],
            'Sending',
        ],
        [
            'all done',
            'completed',
            { ...base, a_pending: 0 },
            [1000, 0, 0, 1, false],
            'Completed',
        ],
        [
            'paused with resends left',
            'paused',
            { ...base, a_pending: 11, recipients_retry: 11 },
            [989, 0, 11, 1, true],
            'Paused',
        ],
    ] as const)('%s', (_, status, counts, want, label) => {
        const c = { status, counts, total_recipients: 1000 };
        const p = progressOf(c);
        expect([p.done, p.pending, p.waiting, p.ratio, p.resendsOnly]).toEqual(
            want,
        );
        expect(p.done + p.pending + p.waiting).toBe(p.total);
        expect(statusText(t, c)).toBe(label);
        const s = summarize(counts, 1000);
        expect([s.done, s.waiting, s.percent, s.resendsOnly]).toEqual([
            want[0],
            want[2],
            want[3] * 100,
            want[4],
        ]);
    });

    test('nobody is failed and waiting at once', () => {
        const counts = { failed: 11, a_failed: 0, recipients_retry: 11 };
        expect(progressOf({ total_recipients: 50, counts }).failed).toBe(0);
        expect(summarize(counts, 50).failed).toBe(0);
    });

    test('the next try is told only while it is ahead', () => {
        const at = (x: string) => x;
        const next = new Date(Date.now() + 3_600_000).toISOString();
        expect(resendText(t, 0, next, at)).toBeNull();
        expect(resendText(t, 11, next, at)).toBe(
            `11 people are tried again later · next try ${next}`,
        );
        for (const none of [undefined, null, '2020-01-01T00:00:00Z'])
            expect(resendText(t, 1, none, at)).toBe(
                '1 person is tried again later',
            );
    });
});

test('actions follow the status, the role and the read-only plan', () => {
    const all = () => true;
    expect(allowedActions('draft', all)).toEqual(['start', 'delete']);
    expect(allowedActions('draft', all, true)).toEqual(['delete']);
    expect(allowedActions('running', all)).toEqual(['pause', 'cancel']);
    expect(allowedActions('paused', all)).toEqual(['resume', 'cancel']);
    expect(allowedActions('paused', all, true)).toEqual(['cancel']);
    expect(allowedActions('completed', all)).toEqual(['delete']);
    const viewer = (p: string) => p === 'campaigns.read';
    expect(allowedActions('running', viewer)).toEqual([]);
    expect(isActive('running')).toBe(true);
    expect(isActive('paused')).toBe(false);
});

test('a live event patches only its own campaign', () => {
    const c = {
        id: 'c1',
        status: 'running' as const,
        counts: { a_sent: 1 },
        eta_seconds: 90,
    };
    const next = applyCampaignEvent(c, {
        campaign_id: 'c1',
        status: 'paused',
        counts: { a_sent: 5 },
        rate: 12.5,
        paused_reason: 'manual',
    });
    expect(next).toMatchObject({
        status: 'paused',
        counts: { a_sent: 5 },
        send_rate: 12.5,
        paused_reason: 'manual',
        eta_seconds: 90,
    });
    expect(applyCampaignEvent(c, { campaign_id: 'c2', status: 'failed' })).toBe(
        c,
    );
});

test('ETA reads like a person would say it', () => {
    const u = { h: 'h', min: 'min', s: 's' };
    expect(formatEta(null, u)).toBeNull();
    expect(formatEta(40, u)).toBe('40 s');
    expect(formatEta(300, u)).toBe('5 min');
    expect(formatEta(3900, u)).toBe('1 h 5 min');
    expect(formatEta(7200, u)).toBe('2 h');
});

test('the wizard builds the create, start and preflight bodies', () => {
    const s = base();
    expect(wizardProblems(s)).toEqual([]);
    expect(createBody(s)).toEqual({
        name: 'Winter sale',
        phone_number_id: 'pn1',
        audience: { tag_id: 'tag1' },
        template_name: 'winter_sale',
        template_language: 'tr',
        template_params: { body: ['{{first_name}}', '25%'] },
    });
    expect(preflightBody(s)).toEqual({
        audience: { tag_id: 'tag1' },
        template_name: 'winter_sale',
        template_language: 'tr',
        phone_number_id: 'pn1',
    });
});

test('audiences: everyone, a tag, a group, a segment or the unreached', () => {
    expect(audienceOf(base({ audienceKind: 'all' }))).toEqual({ all: true });
    expect(
        audienceOf(base({ audienceKind: 'group', audienceId: 'g' })),
    ).toEqual({ group_id: 'g' });
    expect(
        audienceOf(base({ audienceKind: 'segment', audienceId: 's' })),
    ).toEqual({ segment_id: 's' });
    expect(audienceOf(base({ audienceId: undefined }))).toBeUndefined();
    const previous = { audienceKind: 'previous', audienceId: 'c0' } as const;
    expect(audienceOf(base(previous))).toBeUndefined();
    expect(wizardProblems(base(previous))[0]).toMatchObject({
        reason: 'classes',
        field: 'audience',
    });
    expect(audienceOf(base({ ...previous, classes: ['temporary'] }))).toEqual({
        previous_campaign: { campaign_id: 'c0', classes: ['temporary'] },
    });
});

test('a media header needs a library file and is sent by asset id', () => {
    const tpl = template([
        { type: 'HEADER', format: 'DOCUMENT' },
        { type: 'BODY', text: 'Your catalogue' },
    ]);
    const s = base({ template: tpl, values: emptyValues() });
    expect(wizardProblems(s)).toEqual([
        { step: 'variables', reason: 'file', field: 'media' },
    ]);
    const done = {
        ...s,
        values: {
            ...s.values,
            media: {
                type: 'document' as const,
                asset_id: 'a1',
                filename: 'cat.pdf',
            },
        },
    };
    expect(wizardProblems(done)).toEqual([]);
    expect(createBody(done).template_params).toEqual({
        header_media: { type: 'document', asset_id: 'a1', filename: 'cat.pdf' },
    });
});

test('every missing piece is reported in the order of the steps', () => {
    const fields = (patch: Partial<WizardState>) =>
        wizardProblems(base(patch)).map((p) => `${p.step}:${p.field}`);
    expect(fields({ name: ' ' })).toEqual(['basics:name']);
    expect(fields({ phoneNumberId: undefined })).toEqual(['basics:number']);
    expect(fields({ audienceId: undefined })).toEqual(['audience:audience']);
    expect(fields({ name: '', template: undefined })).toEqual([
        'basics:name',
        'template:template',
    ]);
    expect(fields({ values: emptyValues() })).toContain('variables:body:1');
    expect(fields({ scheduledAt: new Date(Date.now() - 3600_000) })).toEqual([
        'review:schedule',
    ]);
});

test('only a template with something to fill in has a step for it', () => {
    const plain = template([{ type: 'BODY', text: 'Hello' }]);
    expect(wizardSteps(plain)).not.toContain('variables');
    expect(wizardSteps(base().template)).toContain('variables');
    expect(
        wizardSteps(template([{ type: 'HEADER', format: 'IMAGE' }])),
    ).toContain('variables');
    expect(wizardSteps(undefined)).toContain('variables');
});

test('a template Meta has not approved and an offer that ended stop it', () => {
    expect(
        wizardProblems(
            base({ template: { ...base().template!, status: 'PAUSED' } }),
        ),
    ).toEqual([{ step: 'template', reason: 'notApproved', field: 'template' }]);
    const now = Date.parse('2030-01-01T10:00:00Z');
    const offer = template([
        { type: 'LIMITED_TIME_OFFER', limited_time_offer: { text: 'Sale' } },
        { type: 'BODY', text: 'Hi' },
    ]);
    const values = { ...emptyValues(), expirationMs: now + 3600_000 };
    const s = base({ template: offer, values });
    expect(wizardProblems(s, now)).toEqual([]);
    // It would start after the offer's end.
    expect(
        wizardProblems({ ...s, scheduledAt: new Date(now + 7200_000) }, now)[0],
    ).toMatchObject({ step: 'variables', reason: 'expiration' });
});

test('money keeps the fractions of small sums', () => {
    expect(money('12.4', 'USD', 'en-GB')).toBe('US$12.40');
    expect(money('0.0125', 'USD', 'en-GB')).toBe('US$0.0125');
    expect(money('x', 'USD', 'en-GB')).toBe('–');
});

test("the quick choices follow the person's time zone", () => {
    // 10:07 in Istanbul, 02:07 in New York.
    const now = new Date('2030-01-01T07:07:00Z');
    const at = (zone: string) =>
        presets(zone, now).map((p) => p.at.toISOString());
    expect(at('Europe/Istanbul')).toEqual([
        '2030-01-01T08:15:00.000Z',
        '2030-01-02T06:00:00.000Z',
    ]);
    expect(at('America/New_York')[1]).toBe('2030-01-02T14:00:00.000Z');
});

test('shares of several campaigns are of their sums, as in the panel', () => {
    const c = (counts: Record<string, number>, total_recipients: number) => ({
        counts,
        total_recipients,
    });
    const r = resultsOf([
        c(
            {
                a_sent: 80,
                a_delivered: 60,
                a_read: 30,
                a_replied: 6,
                a_failed: 10,
                a_blocked: 10,
            },
            100,
        ),
        c({ a_sent: 20, a_delivered: 20, a_read: 10 }, 20),
    ]);
    expect(r).toMatchObject({ recipients: 120, eligible: 110, sent: 100 });
    expect(r.rates).toMatchObject({ delivery: 0.8, read: 0.5, reply: 0.075 });
    expect(r.rates.sent).toBeCloseTo(100 / 110);
    expect(resultsOf([]).rates.read).toBeNull();
});

test('says why a campaign is paused around a disconnect', () => {
    const t = createTranslator(dictionaries.en, 'en');
    expect(pausedReason(t, 'channel_disconnected')).toMatch(
        /goes on by itself/,
    );
    expect(pausedReason(t, 'template_unavailable')).toMatch(/not approved/);
    // A reason a later server adds is shown as it is.
    // It waits for a person, and says what that person can do.
    expect(pausedReason(t, 'contact_limit')).toMatch(
        /does not continue by itself.*cancel it/,
    );
    expect(pausedReason(t, 'something_new')).toContain('something_new');
});

test('a start refused for another category names both costs', () => {
    const t = createTranslator(dictionaries.en, 'en');
    const err = new ApiError(409, 'TEMPLATE_CATEGORY_CHANGED', '', 'r', [
        { field: 'approved_category', message: 'UTILITY' },
        { field: 'current_category', message: 'MARKETING' },
        { field: 'approved_cost', message: '1.000000' },
        { field: 'currency', message: 'USD' },
        { field: 'eligible', message: '12' },
    ]);
    const moved = categoryRefusal(err)!;
    expect(moved).toMatchObject({ approved: 'UTILITY', current: 'MARKETING' });
    // A cost that cannot be priced never looks like zero.
    expect(refusalText(t, moved, 'en-US')).toMatch(
        /Utility → Marketing[^]*\$1\.00 → cannot be estimated[^]*: 12/,
    );
    expect(categoryRefusal(new ApiError(409, 'CONFLICT', ''))).toBeNull();
});
