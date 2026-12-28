import { NextResponse, type NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Who a conversation is with: the initials on a new message's toast. */
export async function GET(req: NextRequest) {
    const headers = { 'Cache-Control': 'no-store' };
    const id = req.nextUrl.searchParams.get('c') ?? '';
    if (!UUID_RE.test(id)) {
        return NextResponse.json({ ok: false }, { status: 404, headers });
    }
    try {
        const { contact } = (
            await api<Schemas['Conversation']>(`/conversations/${id}`, {
                // Without an answer the toast shows an icon.
                patient: false,
            })
        ).data;
        return NextResponse.json(
            {
                ok: true,
                data: {
                    id: contact.id,
                    name: contact.name || contact.profile_name || contact.phone,
                },
            },
            { headers },
        );
    } catch {
        return NextResponse.json({ ok: false }, { status: 502, headers });
    }
}
