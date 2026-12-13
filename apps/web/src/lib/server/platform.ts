import 'server-only';

import { cache } from 'react';
import { redirect } from 'next/navigation';
import { api, ApiError, type ApiResult } from './api';
import { isSessionEnd } from '../session-end';
import { getPlatformToken } from './session';
import { withNext } from '../safe-next';
import type { Schemas } from '@/lib/types';

export type PlatformMe = Schemas['PlatformMe'];

type Options = Parameters<typeof api>[1];

/**
 * Calls the Go API with the platform admin's session (admin host). A read
 * that finds the session ended goes to sign-out: moving between pages does
 * not render the layout (and its check) again. Writes throw; runAction
 * handles them.
 */
export async function papi<T>(
    path: string,
    o: Options = {},
): Promise<ApiResult<T>> {
    try {
        return await api<T>(path, { auth: 'platform', ...o });
    } catch (err) {
        if ((o?.method ?? 'GET') === 'GET' && isSessionEnd(err))
            redirect('/logout');
        throw err;
    }
}

/** The signed-in platform admin, or null (cached per render). */
export const tryPlatformMe = cache(
    async (): Promise<PlatformMe | null | 'invalid'> => {
        if (!(await getPlatformToken())) return null;
        try {
            return (await api<PlatformMe>('/platform/me', { auth: 'platform' }))
                .data;
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) return 'invalid';
            throw err;
        }
    },
);

/**
 * The signed-in platform admin. Without a session: the sign-in page; with
 * an ended one: sign-out (clears the cookie). Admins without two-factor
 * authentication must enrol first.
 */
export async function requirePlatformMe(
    opts: { allowMfaPending?: boolean; next?: string } = {},
): Promise<PlatformMe> {
    const me = await tryPlatformMe();
    // next: where a fresh sign-in continues (the admin consent page).
    if (me === null) redirect(withNext('/login', opts.next));
    if (me === 'invalid') redirect(withNext('/logout', opts.next));
    if (me.mfa_required && !opts.allowMfaPending) redirect('/enroll');
    return me;
}
