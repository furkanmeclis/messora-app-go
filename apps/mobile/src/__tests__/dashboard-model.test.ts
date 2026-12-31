import {
    attentionOf,
    dayPart,
    summaryClause,
    waitingCount,
    type AttentionContext,
} from '@/features/dashboard/attention';
import {
    PULSE_MS,
    isLiveLeader,
    opsEffect,
    sectionsFor,
} from '@/features/dashboard/api';
import {
    figureView,
    homeFigures,
    visibleFigures,
} from '@/features/dashboard/figures';
import {
    applyCampaign,
    formatDuration,
    isSending,
    progressSegments,
    summarize,
    waitingFor,
    type OpsCampaign,
} from '@/features/dashboard/model';
import {
    actorLabel,
    actorsOf,
    changeLines,
    type AuditLog,
} from '@/features/audit/api';
import { groupNumbers, qualityOf, tierOf } from '@/features/channels/api';
import {
    invitableRoles,
    permissionsByArea,
    sortMembers,
    type Member,
} from '@/features/team/api';

const campaign = (over: Partial<OpsCampaign> = {}): OpsCampaign => ({
    id: 'c1',
    name: 'Winter sale',
    status: 'running',
    priority: 'normal' as OpsCampaign['priority'],
    phone_number_id: 'p1',
    display_phone_number: '+90 212 555 01 23',
    total_recipients: 100,
    counts: { sent: 10, delivered: 20, read: 5, failed: 5 },
    cost_micros: 0,
    currency: 'TRY',
    spam_errors: 0,
    ...over,
});

describe('dashboard model', () => {
    test('summarizes progress like the panel', () => {
        const s = summarize(
            { sent: 10, delivered: 20, read: 5, failed: 5, skipped: 10 },
            100,
        );
        expect(s.done).toBe(50);
        expect(s.percent).toBe(50);
        const segs = progressSegments(s, {
            read: 'R',
            delivered: 'D',
            sent: 'S',
            unknown: 'U',
            failed: 'F',
            skipped: 'K',
        });
        // Empty segments are dropped, order is read → skipped.
        expect(segs.map((x) => x.label)).toEqual(['R', 'D', 'S', 'F', 'K']);
        expect(summarize({}, 0).percent).toBe(0);
    });

    test('applies campaign events in place and asks for a refetch on state changes', () => {
        const list = [campaign()];
        const progress = applyCampaign(list, {
            campaign_id: 'c1',
            counts: {
                sent: 50,
                a_err_131048: 2,
                // Put off and marketing turned off: no spam errors.
                a_err_131049: 9,
                a_err_131050: 4,
            },
            rate: 12,
            eta_seconds: 30,
        });
        expect(progress.refetch).toBe(false);
        expect(progress.list[0]!.counts.sent).toBe(50);
        expect(progress.list[0]!.send_rate).toBe(12);
        expect(progress.list[0]!.spam_errors).toBe(2);
        const paused = applyCampaign(progress.list, {
            campaign_id: 'c1',
            status: 'paused',
        });
        expect(paused.refetch).toBe(true);
        expect(paused.list[0]!.eta_seconds).toBeNull();
        expect(applyCampaign(list, { campaign_id: 'x' })).toEqual({
            list,
            refetch: true,
        });
    });

    test('knows when something is sending', () => {
        expect(isSending(undefined)).toBe(false);
        const o = {
            generated_at: '',
            campaigns: {
                counts: {} as never,
                queue: [],
                active: [campaign({ status: 'scheduled' })],
            },
        };
        expect(isSending(o)).toBe(false);
        o.campaigns.active.push(campaign({ id: 'c2', status: 'preparing' }));
        expect(isSending(o)).toBe(true);
    });

    test('formats durations and waiting times', () => {
        const u = { h: 'h', m: 'min', s: 's', d: 'd' };
        expect(formatDuration(45, u)).toBe('45 s');
        expect(formatDuration(125, u)).toBe('2 min');
        expect(formatDuration(7500, u)).toBe('2 h 5 min');
        const now = Date.parse('2026-11-29T12:00:00Z');
        expect(waitingFor('2026-11-29T11:48:00Z', now, u)).toBe('12 min');
        expect(waitingFor('2026-11-29T09:00:00Z', now, u)).toBe('3 h');
        expect(waitingFor('2026-11-26T12:00:00Z', now, u)).toBe('3 d');
    });
});

// The web twin is apps/web/src/lib/home.test.ts: same fixture numbers.
const metric = (value: number, previous: number) => ({ value, previous });

describe('home figures', () => {
    test('figures hide zero periods', () => {
        const figures = homeFigures({
            window_days: 7,
            inbound: metric(0, 0),
            closed: metric(4, 0),
        });
        expect(figures.map((f) => f.key)).toEqual(['closed']);
        expect(homeFigures(undefined)).toEqual([]);
        expect(visibleFigures([undefined, metric(0, 0)])).toEqual([]);
    });

    test('aiOnly replaces closed', () => {
        const both = homeFigures({
            window_days: 7,
            inbound: metric(10, 8),
            first_response_seconds: metric(60, 90),
            campaign_read_rate: metric(5000, 4000),
            ai_only: metric(3, 1),
            closed: metric(9, 7),
        });
        expect(both.map((f) => f.key)).toEqual([
            'inbound',
            'firstResponse',
            'readRate',
            'aiOnly',
        ]);
        const noAI = homeFigures({
            window_days: 7,
            inbound: metric(10, 8),
            closed: metric(9, 7),
        });
        expect(noAI.map((f) => f.key)).toEqual(['inbound', 'closed']);
        // AI on but it answered nothing in either week: closed takes its place.
        const quiet = homeFigures({
            window_days: 7,
            ai_only: metric(0, 0),
            closed: metric(2, 1),
        });
        expect(quiet.map((f) => f.key)).toEqual(['closed']);
    });

    test('a faster first response is the good direction', () => {
        const [f] = homeFigures({
            window_days: 7,
            first_response_seconds: metric(60, 120),
        });
        expect(f).toEqual({
            key: 'firstResponse',
            value: 60,
            previous: 120,
            better: 'down',
        });
    });

    test('figures read as a signed change, coloured by the good direction', () => {
        const t = ((k: string, v?: object) =>
            k + JSON.stringify(v ?? {})) as never;
        const dur = (s: number) => `${s}s`;
        expect(
            figureView(
                { key: 'inbound', value: 120, previous: 100, better: 'up' },
                t,
                'en-GB',
                dur,
            ),
        ).toEqual({
            value: '120',
            change: '+20%',
            tone: 'good',
            direction: 'up',
        });
        const faster = figureView(
            { key: 'firstResponse', value: 60, previous: 120, better: 'down' },
            t,
            'en-GB',
            dur,
        );
        expect(faster.value).toBe('60s');
        expect(faster.tone).toBe('good');
        expect(faster.change).toMatch(/^dashboard\.figures\.faster/);
        expect(faster.change).toMatch(/"percent":"50%"/);
        expect(
            figureView(
                { key: 'closed', value: 4, previous: 0, better: 'up' },
                t,
                'en-GB',
                dur,
            ).change,
        ).toBeUndefined();
        const rate = figureView(
            { key: 'readRate', value: 6400, previous: 6700, better: 'up' },
            t,
            'en-GB',
            dur,
        );
        expect(rate.value).toBe('64%');
        expect(rate.tone).toBe('bad');
        expect(rate.change).toMatch(/"points":"−3"/);
        const same = figureView(
            { key: 'inbound', value: 10, previous: 10, better: 'up' },
            t,
            'en-GB',
            dur,
        );
        expect(same.tone).toBe('neutral');
        expect(same.change).toMatch(/figures\.same/);
    });
});

test('asks for the week figures at most once a minute', () => {
    const all = 'campaigns,conversations,automations,alerts,pulse';
    expect(sectionsFor(false, 1000, 1000).join(',')).toBe(all);
    expect(sectionsFor(true, undefined, 1000).join(',')).toBe(all);
    expect(sectionsFor(true, 1000, 1000 + PULSE_MS - 1)).not.toContain('pulse');
    expect(sectionsFor(true, 1000, 1000 + PULSE_MS).join(',')).toBe(all);
});

test('the strip leaves inbox events alone; the home re-reads on them', () => {
    for (const type of [
        'conversation.updated',
        'conversation.handoff',
        'message.created',
    ]) {
        expect(opsEffect('strip', 'inbox:all', type)).toBeNull();
        expect(opsEffect('strip', 'personal:u1', type)).toBeNull();
        expect(opsEffect('home', 'inbox:all', type)).toBe('refetch');
    }
    for (const mode of ['home', 'strip'] as const) {
        expect(opsEffect(mode, 'system:ops', 'ops.updated')).toBe('refetch');
        expect(opsEffect(mode, '', 'realtime.resynced')).toBe('resync');
        expect(opsEffect(mode, 'campaign:all', 'campaign.progress')).toBe(
            'campaign',
        );
    }
});

test('one listener acts per query: the home before the strip', () => {
    const strip = { id: 's', mode: 'strip' as const };
    const home = { id: 'h', mode: 'home' as const };
    expect(isLiveLeader([strip], 's')).toBe(true);
    expect(isLiveLeader([strip, home], 's')).toBe(false);
    expect(isLiveLeader([strip, home], 'h')).toBe(true);
    expect(isLiveLeader([home, { id: 'h2', mode: 'home' }], 'h2')).toBe(false);
    expect(isLiveLeader([], 'x')).toBe(false);
});

describe('attention', () => {
    const t = ((k: string, v?: object) => k + JSON.stringify(v ?? {})) as never;
    const NOW = Date.parse('2026-11-29T12:00:00Z');
    const ctx = (over: Partial<AttentionContext> = {}): AttentionContext => ({
        mfaEnabled: true,
        setupCompleted: null,
        now: NOW,
        ...over,
    });
    const waiter = (id: string, since: string) => ({
        conversation_id: id,
        contact_id: 'k',
        contact_name: 'Ayşe',
        phone_e164: '+905321234567',
        waiting_since: since,
        unread_count: 1,
        owner_type: 'none',
        assignee_id: null,
        assignee_name: null,
    });
    const counts = {
        running: 0,
        preparing: 0,
        scheduled: 0,
        paused: 0,
        paused_limit: 0,
        paused_spam: 0,
        paused_offer: 0,
        completed_today: 0,
        failed_today: 0,
    };
    const base = {
        generated_at: '2026-11-29T12:00:00Z',
        conversations: {
            awaiting_human: [
                {
                    conversation_id: 'h1',
                    contact_id: 'k1',
                    contact_name: 'Can',
                    phone_e164: '+905320000000',
                    escalated_at: '2026-11-29T11:30:00Z',
                    reason: 'customer_request',
                },
            ],
            awaiting_human_total: 1,
            unassigned: [
                waiter('u1', '2026-11-29T11:50:00Z'),
                waiter('u2', '2026-11-29T10:00:00Z'),
            ],
            unassigned_total: 2,
            waiting_reply: [],
            waiting_reply_total: 0,
            ai_active: 0,
            recent_inbound: [],
            recent_outbound: [],
        },
        campaigns: {
            counts: { ...counts, failed_today: 1 },
            queue: [],
            active: [
                campaign({ id: 'm', status: 'paused', paused_reason: null }),
                campaign({
                    id: 'l',
                    status: 'paused_limit',
                    paused_reason: 'messaging_limit',
                }),
                campaign({
                    id: 's',
                    status: 'paused',
                    paused_reason: 'spam_protection',
                }),
                campaign({
                    id: 'q',
                    status: 'paused',
                    paused_reason: 'quiet_hours',
                }),
            ],
        },
    } as never;

    test('ranks danger, warning, info and the oldest first', () => {
        const { items } = attentionOf(
            t,
            'en',
            base,
            (iso) => iso,
            ctx({ mfaEnabled: false, setupCompleted: false }),
        );
        expect(items.map((x) => [x.kind, x.tone])).toEqual([
            ['people', 'danger'],
            ['unassigned', 'warning'],
            ['campaign', 'warning'],
            ['campaign', 'warning'],
            ['campaign', 'warning'],
            ['mfa', 'info'],
            ['setup', 'info'],
        ]);
        const unassigned = items[1]!;
        expect(unassigned.path).toBe('/inbox?filter=unassigned');
        // The oldest of the two has waited two hours.
        expect(unassigned.note).toMatch(/"age":"2 dashboard\.units\.h/);
        // A pause for Meta's messaging limit is nobody's to fix.
        expect(items.map((x) => x.path)).toEqual([
            '/inbox?filter=waitingHuman',
            '/inbox?filter=unassigned',
            '/campaigns/m',
            '/campaigns/s',
            '/campaigns',
            '/settings/security',
            undefined,
        ]);
        expect(items[6]!.web).toBe('/welcome');
    });

    test('waitingCount ignores info rows', () => {
        const { items } = attentionOf(
            t,
            'en',
            base,
            (iso) => iso,
            ctx({ mfaEnabled: false, setupCompleted: false }),
        );
        expect(waitingCount(items)).toBe(5);
        const quiet = attentionOf(
            t,
            'en',
            { generated_at: '' },
            (iso) => iso,
            ctx({ mfaEnabled: false, setupCompleted: false }),
        );
        expect(quiet.items).toHaveLength(2);
        expect(waitingCount(quiet.items)).toBe(0);
    });

    test('info rows only while they apply', () => {
        const keys = (c: AttentionContext) =>
            attentionOf(
                t,
                'en',
                { generated_at: '' },
                (iso) => iso,
                c,
            ).items.map((x) => x.kind);
        expect(keys(ctx())).toEqual([]);
        expect(keys(ctx({ mfaEnabled: false }))).toEqual(['mfa']);
        expect(keys(ctx({ setupCompleted: true }))).toEqual([]);
        expect(keys(ctx({ setupCompleted: false }))).toEqual(['setup']);
    });

    test('the summary prefers a sending campaign, then the AI, then a waiting customer', () => {
        const running = {
            generated_at: '',
            campaigns: {
                counts,
                queue: [],
                active: [
                    campaign({
                        status: 'running',
                        counts: { sent: 64 },
                        total_recipients: 100,
                    }),
                ],
            },
            pulse: { window_days: 7, ai_only: metric(212, 100) },
        } as never;
        expect(summaryClause(running, t, NOW)).toBe(
            'dashboard.summary.campaign{"name":"Winter sale","percent":64}',
        );
        expect(
            summaryClause(
                {
                    generated_at: '',
                    pulse: { window_days: 7, ai_only: metric(212, 100) },
                } as never,
                t,
                NOW,
            ),
        ).toBe('dashboard.summary.aiOnly{"count":212}');
        expect(summaryClause(base, t, NOW)).toMatch(
            /^dashboard\.summary\.waiting\{"name":"Ayşe","age":"2 /,
        );
        expect(summaryClause({ generated_at: '' }, t, NOW)).toBeNull();
    });

    test('the greeting follows the clock of the member', () => {
        const at = Date.parse('2026-11-29T06:30:00Z');
        expect(dayPart(at, 'Europe/Istanbul')).toBe('morning');
        expect(dayPart(at, 'America/New_York')).toBe('evening');
        expect(dayPart(Date.parse('2026-11-29T12:00:00Z'), 'UTC')).toBe(
            'afternoon',
        );
    });
});

describe('team helpers', () => {
    const m = (id: string, role: Member['role']['key'], status = 'active') =>
        ({
            id,
            name: id,
            email: `${id}@x.test`,
            status,
            role: { key: role, name: role },
        }) as Member;

    test('sorts active members by role and name', () => {
        const out = sortMembers([
            m('zed', 'agent'),
            m('old', 'owner', 'disabled'),
            m('amy', 'agent'),
            m('bob', 'admin'),
        ]);
        expect(out.map((x) => x.id)).toEqual(['bob', 'amy', 'zed', 'old']);
    });

    test('never invites above the own role', () => {
        expect(invitableRoles('owner')).toEqual([
            'owner',
            'admin',
            'manager',
            'agent',
        ]);
        expect(invitableRoles('admin')).toEqual(['admin', 'manager', 'agent']);
        expect(invitableRoles('manager')).toEqual(['manager', 'agent']);
    });

    test('groups permissions by area with what the role has', () => {
        const g = permissionsByArea(
            [
                { key: 'users.manage', module: 'users', description: 'U' },
                { key: 'audit.read', module: 'audit', description: 'A' },
            ],
            ['audit.read'],
        );
        expect(g.map((x) => x.area)).toEqual(['audit', 'users']);
        expect(g[0]!.items[0]!.on).toBe(true);
        expect(g[1]!.items[0]!.on).toBe(false);
    });
});

describe('channel helpers', () => {
    test('normalises quality and tiers', () => {
        expect(qualityOf('GREEN')).toBe('GREEN');
        expect(qualityOf('NA')).toBe('UNKNOWN');
        expect(tierOf('TIER_10K')).toBe('10K');
        expect(tierOf('TIER_UNLIMITED')).toBeNull();
        expect(tierOf('')).toBe('');
    });

    test('groups numbers under their account', () => {
        const g = groupNumbers(
            [{ id: 'a1' } as never],
            [
                { id: 'n1', account_id: 'a1' } as never,
                { id: 'n2', account_id: 'gone' } as never,
            ],
        );
        expect(g).toHaveLength(2);
        expect(g[0]!.numbers.map((n) => n.id)).toEqual(['n1']);
        expect(g[1]!.account).toBeNull();
    });
});

describe('audit helpers', () => {
    const words = {
        system: 'System',
        unknown: '?',
        apiKey: 'Key',
        assistant: 'Assistant',
    };
    test('labels actors with the way they acted', () => {
        expect(actorLabel({ type: 'system' }, words)).toBe('System');
        expect(
            actorLabel({ type: 'user', name: 'Ayşe', via: 'assistant' }, words),
        ).toBe('Ayşe · Assistant');
        expect(
            actorLabel(
                {
                    type: 'user',
                    name: 'Ayşe',
                    via: 'mcp',
                    via_client: 'Claude',
                },
                words,
            ),
        ).toBe('Ayşe · Claude');
        expect(actorLabel({ type: 'api_key' }, words)).toBe('Key');
    });

    test('renders changes and collects actors', () => {
        expect(changeLines({ name: ['A', 'B'], on: true, x: null })).toEqual([
            'name: A → B',
            'on: true',
            'x: —',
        ]);
        const log = (id: string, actor: AuditLog['actor']) =>
            ({
                id,
                actor,
                action: 'a',
                changes: {},
                occurred_at: '',
            }) as AuditLog;
        expect(
            actorsOf([
                log('1', { type: 'user', id: 'u1', name: 'Ayşe' }),
                log('2', { type: 'user', id: 'u1', name: 'Ayşe' }),
                log('3', { type: 'system' }),
            ]),
        ).toEqual([{ id: 'u1', name: 'Ayşe' }]);
    });
});
