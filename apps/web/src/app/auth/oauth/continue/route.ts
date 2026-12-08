import { headers } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { requestOrigin } from '@/lib/server/tenant-host';
import { safeNext } from '@/lib/server/actions';
import { setMfaToken } from '@/lib/server/session';

/**
 * A GitHub, Google or Apple sign-in started at a Kurumsal address whose person
 * uses TOTP: the challenge (valid 5 minutes, bound to this workspace) comes
 * back here from the shared host, and the code step follows here.
 */
export async function GET(req: NextRequest) {
    const origin = requestOrigin(await headers());
    const token = req.nextUrl.searchParams.get('token') ?? '';
    if (!token.startsWith('msm_')) {
        return NextResponse.redirect(`${origin}/login?expired=1`, 303);
    }
    await setMfaToken(token);
    const next = safeNext(req.nextUrl.searchParams.get('next') ?? '/');
    return NextResponse.redirect(
        `${origin}/login/verify?next=${encodeURIComponent(next)}`,
        303,
    );
}
