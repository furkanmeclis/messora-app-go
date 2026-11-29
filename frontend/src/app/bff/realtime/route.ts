import { NextResponse, type NextRequest } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

/*
 * Centrifugo tokens and re-syncs for the browser's realtime client
 * (components/realtime.tsx). The Go API signs the tokens with the secret it
 * shares with Centrifugo; this route only relays them on the user's own
 * session, so neither the session token nor any secret reaches the browser.
 *
 * A route handler and not Server Actions: Next.js runs a page's Server
 * Actions one at a time and ties them to the build that rendered the page,
 * so token refreshes queued behind a slow action, or made by a tab opened
 * before a deploy, stalled or failed for good. A plain fetch runs in
 * parallel and keeps working across deploys.
 */

type Body = { op?: unknown; channel?: unknown; since?: unknown };

const CHANNEL_RE = /^[A-Za-z0-9:#_-]{3,128}$/;

function fail(status: number, code: string, message: string) {
    return NextResponse.json(
        { ok: false, code, message },
        { status, headers: { 'Cache-Control': 'no-store' } },
    );
}

export async function POST(req: NextRequest) {
    // Only the panel's own pages call this (no cross-site use of the
    // session cookie, even though the answer is not readable cross-site).
    const site = req.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') {
        return fail(403, 'FORBIDDEN', 'Cross-site request refused.');
    }
    let body: Body;
    try {
        body = (await req.json()) as Body;
    } catch {
        return fail(400, 'VALIDATION_FAILED', 'Invalid body.');
    }
    const channel = typeof body.channel === 'string' ? body.channel : '';
    try {
        let data: unknown;
        switch (body.op) {
            case 'connection': {
                const r = await api<Schemas['RealtimeToken']>(
                    '/realtime/connection-token',
                    { method: 'POST' },
                );
                data = {
                    token: r.data.token,
                    channelPrefix: r.data.channel_prefix ?? '',
                };
                break;
            }
            case 'subscription': {
                if (!CHANNEL_RE.test(channel)) {
                    return fail(403, 'CHANNEL_FORBIDDEN', 'Unknown channel.');
                }
                const r = await api<Schemas['RealtimeToken']>(
                    '/realtime/subscription-token',
                    { method: 'POST', body: { channel } },
                );
                data = r.data.token;
                break;
            }
            case 'sync': {
                const since = typeof body.since === 'string' ? body.since : '';
                if (
                    !CHANNEL_RE.test(channel) ||
                    Number.isNaN(Date.parse(since))
                ) {
                    return fail(
                        400,
                        'VALIDATION_FAILED',
                        'Invalid channel or time.',
                    );
                }
                const q = new URLSearchParams({ channel, since });
                const r = await api<Schemas['RealtimeSync']>(
                    `/realtime/sync?${q}`,
                );
                data = r.data;
                break;
            }
            default:
                return fail(400, 'VALIDATION_FAILED', 'Unknown operation.');
        }
        return NextResponse.json(
            { ok: true, data },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (err) {
        if (err instanceof ApiError) {
            return fail(err.status, err.code, err.message);
        }
        return fail(502, 'UNAVAILABLE', 'The API is not reachable.');
    }
}
