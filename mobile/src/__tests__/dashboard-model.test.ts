import {
    activitySeries,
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
            counts: { sent: 50, a_err_131048: 2 },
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

    test('fills the 24 hours of activity', () => {
        const now = new Date('2026-11-29T12:30:00Z');
        const s = activitySeries(
            [{ hour: '2026-11-29T11:00:00Z', outbound: 4, inbound: 2 }],
            now,
            'en-GB',
        );
        expect(s.outbound).toHaveLength(24);
        expect(s.outbound[22]!.value).toBe(4);
        expect(s.inbound[22]!.value).toBe(2);
        expect(s.outbound[23]!.value).toBe(0);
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
