import { headers } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { safeNext } from '@/lib/server/actions';
import { setSessionToken } from '@/lib/server/session';
import { requestOrigin } from '@/lib/server/tenant-host';
import type { Me } from '@/lib/types';
import type { SwitchWorkspaceResponse } from '@/lib/auth/contracts';
import { withoutWorkspace, workspaceId } from '@/lib/workspace-link';

/**
 * Opens the workspace a link into the shared app host names (e-mails link
 * to e.g. `/billing?workspace=<id>`), then the page: when the signed-in
 * session belongs to another workspace of the same person, it is replaced
 * by a session of the named one (the API ends the old one). A person who
 * is not a member there stays where they are; a Kurumsal workspace is
 * opened at its own address. Nothing else changes, so following such a
 * link from another site can at most switch between the visitor's own
 * workspaces.
 */
export async function GET(req: NextRequest) {
    const origin = requestOrigin(await headers());
    const to = workspaceId(req.nextUrl.searchParams.get('to'));
    const next = withoutWorkspace(
        safeNext(req.nextUrl.searchParams.get('next')),
    );
    if (to) {
        try {
            const me = (await api<Me>('/me')).data;
            if (me.tenant?.id !== to && !me.support) {
                const r = (
                    await api<SwitchWorkspaceResponse>(
                        '/auth/switch-workspace',
                        { method: 'POST', body: { tenant_id: to } },
                    )
                ).data;
                if (r.session) {
                    await setSessionToken(
                        r.session.session_token,
                        r.session.expires_at,
                        false,
                    );
                } else if (/^https?:\/\//.test(r.redirect_url)) {
                    return NextResponse.redirect(r.redirect_url, 303);
                }
            }
        } catch {
            // Not a member (or the API is unreachable): stay here.
        }
    }
    return NextResponse.redirect(`${origin}${next}`, 303);
}
