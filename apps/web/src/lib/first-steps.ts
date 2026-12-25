/**
 * The first steps of a new company, ticked from what is really there, not
 * from what was clicked. Pure: unit-tested.
 */

export type FirstStepKey =
    'number' | 'message' | 'contacts' | 'team' | 'campaign';

export type FirstStep = { key: FirstStepKey; done: boolean; href: string };

export type FirstStepsState = {
    /** The connected number as people write it; "" without one. */
    phone: string;
    steps: FirstStep[];
    /** No conversation and no campaign yet: there is nothing to measure. */
    empty: boolean;
};

export type FirstStepsInput = {
    phones: readonly { display_phone_number: string; is_default: boolean }[];
    conversations: number;
    contacts: number;
    /** People and open invitations, the owner included. */
    people: number;
    campaigns: number;
};

/** The steps, or null once there is nothing left to do. */
export function firstSteps(i: FirstStepsInput): FirstStepsState | null {
    const phone = i.phones.find((p) => p.is_default) ?? i.phones[0];
    const steps: FirstStep[] = [
        { key: 'number', done: !!phone, href: '/welcome' },
        { key: 'message', done: i.conversations > 0, href: '/inbox' },
        // Whoever writes becomes a contact, so one alone is no list yet.
        { key: 'contacts', done: i.contacts > 1, href: '/contacts/import' },
        { key: 'team', done: i.people > 1, href: '/settings/team' },
        { key: 'campaign', done: i.campaigns > 0, href: '/campaigns/new' },
    ];
    if (steps.every((s) => s.done)) return null;
    return {
        phone: phone?.display_phone_number ?? '',
        steps,
        empty: i.conversations === 0 && i.campaigns === 0,
    };
}

/** The cookie that hides the list on this device, per workspace. */
export function firstStepsCookie(tenantId: string): string {
    return `messora_first_steps_${tenantId}`;
}
