import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage } from '@/lib/server/actions';
import { getAppearance } from '@/lib/server/appearance';
import { requireMe } from '@/lib/server/auth';
import { myMemberships } from '@/lib/server/memberships';
import type { Schemas } from '@/lib/types';
import { AuthCard, AuthShell } from '../../(auth)/_components/shell';
import { ConsentCard } from './consent-card';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mcp.consent.metaTitle') };
}

/** The authorization request's parameters (RFC 6749 §4.1.1, PKCE, RFC 8707). */
const PARAMS = [
    'response_type',
    'client_id',
    'redirect_uri',
    'scope',
    'state',
    'code_challenge',
    'code_challenge_method',
    'resource',
] as const;

type Request = Schemas['OAuthAuthorizationRequest'];

/**
 * The OAuth consent screen of the MCP server (docs/MCP.md): an AI client
 * (Claude, ChatGPT, Cursor …) sends the member here; the API checks the
 * request and describes the client, the workspace and the tool packs.
 */
export default async function AuthorizePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const me = await requireMe();
    const t = await getT();
    const sp = await searchParams;
    const req: Record<string, string> = {};
    for (const k of PARAMS) {
        const v = sp[k];
        const s = Array.isArray(v) ? v[0] : v;
        if (s) req[k] = s.slice(0, 1000);
    }
    const request = { client_id: '', ...req } as Request;
    let consent: Schemas['OAuthConsent'];
    try {
        consent = (
            await api<Schemas['OAuthConsent']>('/oauth/consent/preview', {
                method: 'POST',
                body: request,
            })
        ).data;
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        const back = err.details?.find(
            (d) => d.field === 'redirect_url',
        )?.message;
        return (
            <AuthShell>
                <AuthCard
                    icon={CircleAlert}
                    tone="danger"
                    title={t('mcp.consent.errorTitle')}
                    description={await errorMessage(err)}
                >
                    <div
                        className="mt-6 flex flex-wrap gap-2"
                        data-testid="consent-error"
                    >
                        {back && (
                            <Button asChild>
                                <a href={back}>{t('mcp.consent.back')}</a>
                            </Button>
                        )}
                        <Button variant="outline" asChild>
                            <Link href="/">{t('mcp.consent.toPanel')}</Link>
                        </Button>
                    </div>
                </AuthCard>
            </AuthShell>
        );
    }
    const memberships = me.support ? [] : await myMemberships();
    const here = `/oauth/authorize?${new URLSearchParams(req).toString()}`;
    const others = memberships
        .filter((m) => !m.current)
        .map((m) => ({
            id: m.tenant.id,
            name: m.tenant.name,
            href: `/auth/switch?to=${m.tenant.id}&next=${encodeURIComponent(here)}`,
        }));
    return (
        <AuthShell>
            <ConsentCard
                consent={consent}
                request={request}
                support={!!me.support}
                logoUrl={
                    memberships.find((m) => m.current)?.tenant.logo_url ?? null
                }
                others={others}
                workspaceName={
                    (await getAppearance()).organization_name ||
                    consent.workspace.name
                }
            />
        </AuthShell>
    );
}
