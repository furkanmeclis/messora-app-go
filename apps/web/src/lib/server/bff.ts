import 'server-only';

import { NextResponse, type NextRequest } from 'next/server';
import { getT } from '@/i18n/server';
import { errorMessage } from './actions';
import { ApiError } from './api';

const headers = { 'Cache-Control': 'no-store' };

/**
 * Answers a route handler of the panel's own scripts with fn's result as
 * JSON, or with the API's error in the user's language. Other sites cannot
 * call it with the user's cookie.
 */
export async function bffJson(
    req: NextRequest,
    fn: () => Promise<unknown>,
): Promise<NextResponse> {
    const site = req.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin' && site !== 'none') {
        return NextResponse.json(
            { ok: false, code: 'FORBIDDEN' },
            { status: 403, headers },
        );
    }
    try {
        return NextResponse.json({ ok: true, data: await fn() }, { headers });
    } catch (err) {
        if (err instanceof ApiError) {
            return NextResponse.json(
                { ok: false, code: err.code, message: await errorMessage(err) },
                {
                    status: err.status,
                    headers: {
                        ...headers,
                        ...(err.retryAfter && {
                            'Retry-After': String(err.retryAfter),
                        }),
                    },
                },
            );
        }
        return NextResponse.json(
            {
                ok: false,
                code: 'UNAVAILABLE',
                message: (await getT())('errors.API_UNREACHABLE'),
            },
            { status: 502, headers },
        );
    }
}

/**
 * fn's list, or an empty one while the member must first set up two-factor
 * authentication: the panel's background requests may be under way when a
 * company starts to require it, and then there is nothing to show.
 */
export async function listOnceEnrolled<T>(
    fn: () => Promise<{ data?: T[] }>,
): Promise<T[]> {
    try {
        return (await fn()).data ?? [];
    } catch (err) {
        if (err instanceof ApiError && err.code === 'MFA_SETUP_REQUIRED')
            return [];
        throw err;
    }
}

/** For input only a broken client sends. */
export const badRequest = () =>
    NextResponse.json({ ok: false, code: 'BAD_REQUEST' }, { status: 400 });
