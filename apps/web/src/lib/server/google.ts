import 'server-only';

import { errorMessage } from './actions';
import { ApiError } from './api';
import { papi } from './platform';

/** A section's data, or why there is none (the page says what to do). */
export type GoogleResult<T> =
    { ok: true; data: T } | { ok: false; code: string; message: string };

/**
 * Reads a Google section. What Google (or a missing connection) refuses is
 * an answer of the page, not an error page.
 */
export async function googleRead<T>(path: string): Promise<GoogleResult<T>> {
    try {
        const r = await papi<T>(`/platform/google${path}`, {
            timeoutMs: 40_000,
        });
        return { ok: true, data: r.data };
    } catch (err) {
        if (
            err instanceof ApiError &&
            (err.code.startsWith('GOOGLE_') || err.status === 422)
        )
            return {
                ok: false,
                code: err.code,
                message: await errorMessage(err),
            };
        throw err;
    }
}
