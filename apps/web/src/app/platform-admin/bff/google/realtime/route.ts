import { NextResponse } from 'next/server';
import { googleRead } from '@/lib/server/google';
import { getPlatformToken } from '@/lib/server/session';
import type { Schemas } from '@/lib/types';

/** Who is on the website now: the Analytics page asks every half minute. */
export async function GET() {
    const headers = { 'Cache-Control': 'no-store' };
    if (!(await getPlatformToken()))
        return NextResponse.json({ ok: false }, { status: 401, headers });
    try {
        return NextResponse.json(
            await googleRead<Schemas['PlatformGoogleRealtime']>(
                '/analytics/realtime',
            ),
            { headers },
        );
    } catch {
        return NextResponse.json({ ok: false }, { status: 502, headers });
    }
}
