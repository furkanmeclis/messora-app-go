import { headers } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { api, ApiError } from '@/lib/server/api';
import { requestOrigin } from '@/lib/server/tenant-host';
import { isProvider } from '@/lib/auth/providers';
import { safeNext } from '@/lib/server/actions';
import { workspaceId } from '@/lib/workspace-link';
import { parseAttribution } from '@/lib/attribution';
import { startOAuthBrowser } from '@/lib/server/oauth';
import { setInviteCookie, setPlanCookie } from '@/lib/server/invite';
import type { Schemas } from '@/lib/types';

/**
 * Starts signing in (or up) with GitHub, Google or Apple: the API stores the
 * state and PKCE verifier and answers the provider's address.
 */
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ provider: string }> },
) {
    const { provider } = await params;
    const origin = requestOrigin(await headers());
    const sp = req.nextUrl.searchParams;
    const intent = sp.get('intent') === 'signup' ? 'signup' : 'login';
    const back = intent === 'signup' ? '/signup' : '/login';
    if (!isProvider(provider)) {
        return NextResponse.redirect(`${origin}${back}`, 303);
    }
    // A sign-up from an invitation link keeps its code through the provider.
    const invite = intent === 'signup' ? sp.get('invite') : null;
    if (invite) await setInviteCookie(invite);
    if (intent === 'signup') await setPlanCookie(sp.get('plan'));
    try {
        const r = await api<Schemas['OAuthStart']>(
            `/auth/oauth/${provider}/start`,
            {
                method: 'POST',
                auth: 'none',
                body: {
                    intent,
                    next: safeNext(sp.get('next') ?? '/'),
                    workspace:
                        workspaceId(sp.get('workspace') ?? '') ?? undefined,
                    attribution:
                        intent === 'signup'
                            ? parseAttribution(sp.get('attribution'))
                            : undefined,
                    browser: await startOAuthBrowser(provider),
                },
            },
        );
        return NextResponse.redirect(r.data.authorize_url, 303);
    } catch (err) {
        const code = err instanceof ApiError ? err.code : 'generic';
        return NextResponse.redirect(
            `${origin}${back}?oauth_error=${encodeURIComponent(code)}`,
            303,
        );
    }
}
