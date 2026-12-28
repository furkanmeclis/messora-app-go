import {
    createBody,
    wizardProblems,
    type WizardState,
} from '@/features/campaigns/model';
import {
    earliestTry,
    isOwnPlan,
    planBody,
    planProblems,
    type ResendPlan,
} from '@/features/campaigns/resend-plan';
import { emptyValues } from '@/features/templates/params';

const now = Date.parse('2026-03-10T09:00:00Z');
const hours = (n: number) => new Date(now + n * 3_600_000).toISOString();
const earliest = new Date(hours(24));

test('the plan follows the rules of the API', () => {
    const bad = (p: ResendPlan) => planProblems(p, earliest);
    expect(bad({ mode: 'auto' })).toEqual([]);
    expect(bad({ mode: 'at' })).toEqual(['at']);
    expect(bad({ mode: 'at', at: hours(23) })).toEqual(['at']);
    expect(bad({ mode: 'at', at: hours(24) })).toEqual([]);
    expect(bad({ mode: 'at', at: hours(24 * 32) })).toEqual(['at']);
    expect(bad({ mode: 'auto', until: hours(20) })).toEqual(['until']);
    expect(bad({ mode: 'at', at: hours(48), until: hours(48) })).toEqual([
        'until',
    ]);
    expect(bad({ mode: 'at', at: hours(48), until: hours(49) })).toEqual([]);
    expect(bad({ mode: 'off', at: hours(1), until: hours(1) })).toEqual([]);
});

test('only what the mode uses is sent', () => {
    const p = { at: hours(48), attempts: 1, until: hours(60) };
    expect(planBody({ ...p, mode: 'off' })).toEqual({ mode: 'off' });
    expect(planBody({ ...p, mode: 'auto' })).toEqual({
        mode: 'auto',
        attempts: 1,
        until: hours(60),
    });
    expect(planBody({ ...p, mode: 'at' })).toEqual({ ...p, mode: 'at' });
    expect(isOwnPlan({ mode: 'auto', attempts: 2, until: null })).toBe(false);
    expect(isOwnPlan({ mode: 'auto', attempts: 1 })).toBe(true);
});

test('the earliest time', () => {
    expect(earliestTry(undefined, undefined, now)).toEqual(earliest);
    expect(earliestTry(undefined, new Date(hours(10)), now)).toEqual(
        new Date(hours(34)),
    );
    const progress = {
        total: 2,
        done: 1,
        pending: 0,
        retry_waiting: 1,
        percent: 100,
        resends_only: true,
        next_retry_at: hours(3),
        retry_ready_at: hours(5),
    };
    expect(earliestTry(progress, undefined, now)).toEqual(new Date(hours(5)));
    expect(
        earliestTry({ ...progress, resends_only: false }, undefined, now),
    ).toEqual(earliest);
});

test('the wizard sends a chosen plan, and only for marketing', () => {
    const state = (
        category: string,
        resend?: ResendPlan,
        scheduledAt?: Date,
    ): WizardState => ({
        name: 'Sale',
        phoneNumberId: 'p',
        audienceKind: 'all',
        classes: [],
        values: emptyValues(),
        scheduledAt,
        resend,
        template: {
            id: 't',
            name: 'sale',
            language: 'en',
            category,
            status: 'APPROVED',
            components: [{ type: 'BODY', text: 'Hi' }],
        } as unknown as WizardState['template'],
    });
    const early = { mode: 'at' as const, at: hours(20) };
    expect(createBody(state('MARKETING'))).not.toHaveProperty('resend_plan');
    expect(createBody(state('MARKETING', { mode: 'off' }))).toMatchObject({
        resend_plan: { mode: 'off' },
    });
    expect(createBody(state('UTILITY', { mode: 'off' }))).not.toHaveProperty(
        'resend_plan',
    );
    const reasons = (s: WizardState) =>
        wizardProblems(s, now).map((p) => p.reason);
    expect(reasons(state('MARKETING', early))).toEqual(['resendAt']);
    expect(reasons(state('UTILITY', early))).toEqual([]);
    // The day counts from a later start.
    const at = { mode: 'at' as const, at: hours(30) };
    expect(reasons(state('MARKETING', at))).toEqual([]);
    expect(reasons(state('MARKETING', at, new Date(hours(10))))).toEqual([
        'resendAt',
    ]);
});
