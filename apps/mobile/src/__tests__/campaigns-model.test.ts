import type { Schemas } from '@/api/client';
import { emptyValues } from '@/features/inbox/template-params';
import {
    allowedActions,
    applyCampaignEvent,
    audienceOf,
    createBody,
    formatEta,
    headerMediaKind,
    isActive,
    preflightBody,
    progressOf,
    startBody,
    wizardProblem,
    type WizardState,
} from '@/features/campaigns/model';
import { parseLocal, presets } from '@/features/campaigns/schedule';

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
    expect(wizardProblem(s)).toBeNull();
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
    expect(startBody({})).toEqual({});
    const at = new Date('2030-01-02T09:00:00Z');
    expect(startBody({ scheduledAt: at })).toEqual({
        scheduled_at: '2030-01-02T09:00:00.000Z',
    });
});

test('audiences: everyone, a tag, a group or a segment', () => {
    expect(audienceOf(base({ audienceKind: 'all' }))).toEqual({ all: true });
    expect(
        audienceOf(base({ audienceKind: 'group', audienceId: 'g' })),
    ).toEqual({ group_id: 'g' });
    expect(
        audienceOf(base({ audienceKind: 'segment', audienceId: 's' })),
    ).toEqual({ segment_id: 's' });
    expect(audienceOf(base({ audienceId: undefined }))).toBeUndefined();
});

test('a media header needs a library file and is sent by asset id', () => {
    const tpl = template([
        { type: 'HEADER', format: 'DOCUMENT' },
        { type: 'BODY', text: 'Your catalogue' },
    ]);
    expect(headerMediaKind(tpl)).toBe('document');
    const s = base({ template: tpl, values: emptyValues() });
    expect(wizardProblem(s)).toBe('header');
    const done = {
        ...s,
        headerAsset: { id: 'a1', kind: 'document' as const, name: 'cat.pdf' },
    };
    expect(wizardProblem(done)).toBeNull();
    expect(createBody(done).template_params).toEqual({
        header_media: { type: 'document', asset_id: 'a1', filename: 'cat.pdf' },
    });
});

test('the first missing piece is reported', () => {
    expect(wizardProblem(base({ name: ' ' }))).toBe('name');
    expect(wizardProblem(base({ phoneNumberId: undefined }))).toBe('number');
    expect(wizardProblem(base({ audienceId: undefined }))).toBe('audience');
    expect(wizardProblem(base({ template: undefined }))).toBe('template');
    expect(wizardProblem(base({ values: emptyValues() }))).toBe('values');
    expect(
        wizardProblem(base({ scheduledAt: new Date(Date.now() - 3600_000) })),
    ).toBe('schedule');
});

test('local dates and times parse strictly', () => {
    const d = parseLocal('2030-02-03', '9:05');
    expect(d?.getFullYear()).toBe(2030);
    expect(d?.getMonth()).toBe(1);
    expect(d?.getHours()).toBe(9);
    expect(d?.getMinutes()).toBe(5);
    expect(parseLocal('2030-02-30', '10:00')).toBeNull();
    expect(parseLocal('2030-2-3', '10:00')).toBeNull();
    expect(parseLocal('2030-02-03', '24:00')).toBeNull();
    const [hour, morning] = presets(new Date(2030, 0, 1, 10, 7));
    expect(hour!.at.getHours()).toBe(11);
    expect(hour!.at.getMinutes()).toBe(15);
    expect(morning!.at.getDate()).toBe(2);
    expect(morning!.at.getHours()).toBe(9);
});
