import { NextResponse } from 'next/server';
import { tryMe } from '@/lib/server/auth';

/** Who this browser is signed in as (components/action-guard.tsx). */
export async function GET() {
    const { me } = await tryMe();
    return NextResponse.json(
        me ? { identity: `${me.tenant?.id ?? ''}:${me.user.id}` } : {},
        { status: me ? 200 : 401, headers: { 'Cache-Control': 'no-store' } },
    );
}
