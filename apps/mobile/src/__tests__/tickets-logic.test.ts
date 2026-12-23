import { mentionCandidates, mentionHandle } from '@/features/inbox/mentions';
import { slaBadge, ticketPath } from '@/features/tickets/logic';
import { routeForPath } from '@/navigation/deep-links';

const users = [{ id: 'u1', name: 'Ayşe Yılmaz', email: 'ayse@example.com' }];
const departments = [{ id: 'd1', code: 'destek', name: 'Destek' }];

describe('mentionCandidates', () => {
    it('adds department codes only with department notes installed', () => {
        const on = mentionCandidates(users, departments, true);
        expect(on.map((m) => `@${mentionHandle(m)}`)).toEqual([
            '@AyşeYılmaz',
            '@destek',
        ]);
        expect(on[1]?.department).toBe('Destek');
        const off = mentionCandidates(users, departments, false);
        expect(off.map((m) => `@${mentionHandle(m)}`)).toEqual(['@AyşeYılmaz']);
    });
});

describe('ticket links', () => {
    it('maps a ticket to its path and the path to its screen', () => {
        const id = '019b2c3d-0000-7000-8000-000000000301';
        expect(ticketPath(id)).toBe(`/tickets/${id}`);
        expect(routeForPath(`/tickets/${id}`)).toEqual({
            href: `/tickets/${id}`,
            native: true,
        });
        expect(routeForPath('/tickets')).toEqual({
            href: '/tickets',
            native: true,
        });
    });

    it('opens a decided approval with the template requests', () => {
        expect(
            routeForPath(
                '/settings/approvals?request=019b2c3d-0000-7000-8000-000000000301',
            ),
        ).toEqual({ href: '/templates', native: true });
    });
});

describe('slaBadge', () => {
    const now = Date.parse('2026-12-22T10:00:00Z');
    const clock = (over: Record<string, unknown>) => ({
        id: 'k',
        kind: 'first_response' as const,
        state: 'running' as const,
        breached: false,
        breached_at: null,
        due_at: '2026-12-22T10:30:00Z',
        met_at: null,
        started_at: '2026-12-22T09:00:00Z',
        target_minutes: 90,
        ...over,
    });
    it('shows the nearest running clock, warning near the end', () => {
        expect(slaBadge([clock({})], now, 15)).toEqual({
            tone: 'neutral',
            due: '2026-12-22T10:30:00Z',
        });
        expect(
            slaBadge([clock({ due_at: '2026-12-22T10:10:00Z' })], now, 15),
        ).toEqual({ tone: 'warning', due: '2026-12-22T10:10:00Z' });
        expect(slaBadge([clock({ breached: true })], now, 15)).toEqual({
            tone: 'danger',
            due: null,
        });
        expect(slaBadge([clock({ state: 'met' })], now, 15)).toBeNull();
    });
});
