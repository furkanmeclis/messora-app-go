import { NextResponse, type NextRequest } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

/*
 * The notification center's reads and "mark read" (components/
 * notification-center.tsx), relayed on the user's own session. A route
 * handler rather than Server Actions so the bell can refresh while other
 * actions run (Server Actions run one at a time).
 */

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const noStore = { 'Cache-Control': 'no-store' };

function fail(err: unknown) {
    if (err instanceof ApiError) {
        return NextResponse.json(
            { ok: false, code: err.code, message: err.message },
            { status: err.status, headers: noStore },
        );
    }
    return NextResponse.json(
        { ok: false, code: 'UNAVAILABLE', message: 'API unreachable.' },
        { status: 502, headers: noStore },
    );
}

export async function GET(req: NextRequest) {
    const sp = req.nextUrl.searchParams;
    const q = new URLSearchParams();
    const before = sp.get('before');
    if (before && UUID_RE.test(before)) q.set('before', before);
    if (sp.get('unread') === 'true') q.set('unread', 'true');
    const limit = Number(sp.get('limit') ?? 20);
    q.set('limit', String(Math.min(Math.max(limit || 20, 1), 100)));
    try {
        const r = await api<Schemas['NotificationList']>(`/notifications?${q}`);
        return NextResponse.json(
            { ok: true, data: r.data },
            { headers: noStore },
        );
    } catch (err) {
        return fail(err);
    }
}

export async function POST(req: NextRequest) {
    const site = req.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') {
        return NextResponse.json(
            { ok: false, code: 'FORBIDDEN', message: 'Cross-site request.' },
            { status: 403 },
        );
    }
    let body: { id?: unknown };
    try {
        body = (await req.json()) as { id?: unknown };
    } catch {
        body = {};
    }
    const id = typeof body.id === 'string' ? body.id : '';
    if (id && !UUID_RE.test(id)) {
        return NextResponse.json(
            { ok: false, code: 'NOT_FOUND', message: 'Not found.' },
            { status: 404 },
        );
    }
    try {
        const r = await api<{ updated: number; unread_count: number }>(
            id ? `/notifications/${id}/read` : '/notifications/read-all',
            { method: 'POST' },
        );
        return NextResponse.json(
            { ok: true, data: r.data },
            { headers: noStore },
        );
    } catch (err) {
        return fail(err);
    }
}
