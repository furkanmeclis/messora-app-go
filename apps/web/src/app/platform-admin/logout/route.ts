import { headers } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { withNext } from '@/lib/safe-next';
import { papi } from '@/lib/server/platform';
import { clearSession, getPlatformToken } from '@/lib/server/session';
import { requestOrigin } from '@/lib/server/tenant-host';

/**
 * Ends the platform session (best effort) and clears its cookies. A next
 * (an ended session on the admin consent page) survives to the sign-in.
 */
async function logout(req: NextRequest) {
    if (await getPlatformToken()) {
        await papi('/platform/auth/logout', { method: 'POST' }).catch(
            () => undefined,
        );
    }
    await clearSession();
    return NextResponse.redirect(
        `${requestOrigin(await headers())}${withNext('/login', req.nextUrl.searchParams.get('next'))}`,
        303,
    );
}

export const GET = logout;
export const POST = logout;
