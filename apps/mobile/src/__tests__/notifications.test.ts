import {
    groupByDay,
    groupEvents,
    isBillingLink,
    kindLabel,
    mergePages,
    parseTime,
    shortLinks,
    stepTime,
    toInput,
    toggleChannel,
    validQuietHours,
    type EventPreference,
    type Preferences,
} from '@/features/notifications/model';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const ev = (
    kind: string,
    category: string,
    over: Partial<EventPreference> = {},
): EventPreference => ({
    kind,
    category,
    in_app: true,
    push: false,
    mobile_push: true,
    email: false,
    locked: [],
    defaults: { in_app: true, push: false, mobile_push: true, email: false },
    ...over,
});

const prefs = (events: EventPreference[]): Preferences => ({
    events,
    email_digest: 'immediate',
    email_digest_default: 'hourly',
    mobile_previews: false,
    quiet_hours: { enabled: false, start: '22:00', end: '07:00' },
    timezone: 'Europe/Istanbul',
});

describe('notification center helpers', () => {
    it('groups by local day, newest first', () => {
        const now = new Date(2026, 10, 29, 15, 0);
        const at = (d: number, h: number) =>
            new Date(2026, 10, d, h).toISOString();
        const groups = groupByDay(
            [
                { id: 'a', updated_at: at(29, 14) },
                { id: 'b', updated_at: at(29, 1) },
                { id: 'c', updated_at: at(28, 23) },
                { id: 'd', updated_at: at(20, 9) },
            ],
            now,
        );
        expect(groups.map((g) => [g.group, g.items.map((i) => i.id)])).toEqual([
            ['today', ['a', 'b']],
            ['yesterday', ['c']],
            ['earlier', ['d']],
        ]);
    });

    it('merges pages without repeats', () => {
        const n = (id: string) => ({ id }) as never;
        expect(
            mergePages([
                { items: [n('1'), n('2')] },
                { items: [n('2'), n('3')] },
            ]).map((x: { id: string }) => x.id),
        ).toEqual(['1', '2', '3']);
    });

    it('never opens billing pages', () => {
        expect(isBillingLink('/settings/billing')).toBe(true);
        expect(isBillingLink('/billing?tab=invoices')).toBe(true);
        expect(isBillingLink('/plan')).toBe(true);
        expect(isBillingLink('/inbox?c=1')).toBe(false);
        expect(isBillingLink('/planner')).toBe(false);
    });
});

describe('preference matrix', () => {
    const p = prefs([
        ev('campaign.finished', 'campaigns'),
        ev('note.mention', 'inbox', { locked: ['in_app'] }),
        ev('billing.payment_due', 'billing'),
        ev('plan.limit_reached', 'billing'),
        ev('conversation.assigned', 'inbox'),
    ]);

    it('groups by category in a stable order, billing left out', () => {
        expect(
            groupEvents(p.events).map((g) => [
                g.category,
                g.events.map((e) => e.kind),
            ]),
        ).toEqual([
            ['inbox', ['note.mention', 'conversation.assigned']],
            ['campaigns', ['campaign.finished']],
        ]);
    });

    it('toggles one channel and never a locked one', () => {
        const a = toggleChannel(p, 'conversation.assigned', 'email');
        expect(
            a.events.find((e) => e.kind === 'conversation.assigned')?.email,
        ).toBe(true);
        expect(
            a.events.find((e) => e.kind === 'campaign.finished')?.email,
        ).toBe(false);
        const b = toggleChannel(p, 'note.mention', 'in_app');
        expect(b.events.find((e) => e.kind === 'note.mention')?.in_app).toBe(
            true,
        );
        expect(
            toggleChannel(p, 'note.mention', 'mobile_push').events[1]
                ?.mobile_push,
        ).toBe(false);
    });

    it('saves everything but billing events', () => {
        const input = toInput(p);
        expect(input.events.map((e) => e.kind)).toEqual([
            'campaign.finished',
            'note.mention',
            'conversation.assigned',
        ]);
        expect(input.events[0]).toEqual({
            kind: 'campaign.finished',
            in_app: true,
            push: false,
            mobile_push: true,
            email: false,
        });
        expect(input.mobile_previews).toBe(false);
        expect(input.quiet_hours).toEqual(p.quiet_hours);
    });

    it('labels kinds, falling back to the kind itself', () => {
        const en = createTranslator(dictionaries.en, 'en');
        const tr = createTranslator(dictionaries.tr, 'tr');
        expect(kindLabel(en, 'note.mention')).toBe(
            'Someone mentions me in a note',
        );
        expect(kindLabel(tr, 'note.mention')).toBe(
            'Bir notta benden bahsedildiğinde',
        );
        expect(kindLabel(en, 'brand.new_kind')).toBe('brand.new_kind');
    });
});

describe('quiet hours', () => {
    it('parses HH:MM', () => {
        expect(parseTime('07:30')).toBe(450);
        expect(parseTime('24:00')).toBeNull();
        expect(parseTime('7:30')).toBeNull();
    });

    it('steps around the clock and snaps to the step', () => {
        expect(stepTime('22:00', 15)).toBe('22:15');
        expect(stepTime('23:45', 15)).toBe('00:00');
        expect(stepTime('00:00', -15)).toBe('23:45');
        expect(stepTime('22:07', 15)).toBe('22:00');
        expect(stepTime('22:08', 15)).toBe('22:15');
    });

    it('a window may cross midnight but not be empty', () => {
        expect(validQuietHours({ start: '22:00', end: '07:00' })).toBe(true);
        expect(validQuietHours({ start: '09:00', end: '17:00' })).toBe(true);
        expect(validQuietHours({ start: '09:00', end: '09:00' })).toBe(false);
        expect(validQuietHours({ start: 'x', end: '09:00' })).toBe(false);
    });
});

test('addresses in a notification are shortened to what they are', () => {
    expect(
        shortLinks(
            'Failed: https://hooks.example.com/very/long/path/with?token=abc123 (500).',
        ),
    ).toBe('Failed: hooks.example.com/… (500).');
    expect(shortLinks('See https://www.messora.tech/help.')).toBe(
        'See messora.tech/help.',
    );
    expect(shortLinks('No link here')).toBe('No link here');
});
