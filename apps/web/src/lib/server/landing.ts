import 'server-only';

import { api } from './api';
import type { Me, Schemas } from '@/lib/types';

/**
 * Where a person goes after signing in: to the two-factor enrolment their
 * role requires, to the setup while the owner has not touched it yet, else
 * where they were going. A failed read decides nothing: the panel checks
 * again on the next page.
 */
export async function landingPath(token: string, next = '/'): Promise<string> {
    try {
        const me = (await api<Me>('/me', { token })).data;
        if (me.mfa_required) return '/account/security?enroll=1';
        if (next !== '/' || me.user.role.key !== 'owner' || me.support)
            return next;
        const { setup } = (
            await api<Schemas['Settings']>('/settings', { token })
        ).data;
        if (!setup.completed && setup.steps.length === 0) return '/welcome';
    } catch {
        // Unknown: go on.
    }
    return next;
}
