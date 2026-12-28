import { NextResponse } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

/*
 * The menu's count of unread conversations (hooks/use-unread-
 * conversations.ts). A route handler rather than a Server Action so it can
 * be read while other actions run.
 */
export async function GET() {
    const headers = { 'Cache-Control': 'no-store' };
    try {
        const r = await api<Schemas['UnreadConversations']>(
            '/conversations/unread-count',
        );
        return NextResponse.json({ ok: true, data: r.data }, { headers });
    } catch (err) {
        const known = err instanceof ApiError;
        return NextResponse.json(
            { ok: false, code: known ? err.code : 'UNAVAILABLE' },
            { status: known ? err.status : 502, headers },
        );
    }
}
