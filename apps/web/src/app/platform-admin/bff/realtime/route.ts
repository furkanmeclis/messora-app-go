import { NextResponse, type NextRequest } from 'next/server';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';

/*
 * The admin panel's side of app/bff/realtime: the browser's realtime client
 * gets its Centrifugo connection token on the admin's own session. The
 * platform's channels are subscribed by that token, so there are no
 * subscription tokens and nothing to re-sync.
 */

function fail(status: number, code: string, message: string) {
    return NextResponse.json(
        { ok: false, code, message },
        { status, headers: { 'Cache-Control': 'no-store' } },
    );
}

export async function POST(req: NextRequest) {
    // Only the panel's own pages call this.
    const site = req.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') {
        return fail(403, 'FORBIDDEN', 'Cross-site request refused.');
    }
    let op: unknown;
    try {
        op = ((await req.json()) as { op?: unknown }).op;
    } catch {
        return fail(400, 'VALIDATION_FAILED', 'Invalid body.');
    }
    if (op !== 'connection') {
        return fail(403, 'CHANNEL_FORBIDDEN', 'Unknown channel.');
    }
    try {
        const r = await papi<Schemas['RealtimeToken']>(
            '/platform/realtime/connection-token',
            { method: 'POST' },
        );
        return NextResponse.json(
            {
                ok: true,
                data: {
                    token: r.data.token,
                    channelPrefix: r.data.channel_prefix ?? '',
                },
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (err) {
        if (err instanceof ApiError) {
            return fail(err.status, err.code, err.message);
        }
        return fail(502, 'UNAVAILABLE', 'The API is not reachable.');
    }
}
