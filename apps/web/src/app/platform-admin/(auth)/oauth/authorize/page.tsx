import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { errorMessage } from '@/lib/server/actions';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AuthCard } from '@/app/(auth)/_components/shell';
import { AdminConsentCard } from './consent-card';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mcp.gate.consent.metaTitle') };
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
 * The admin MCP gate's consent screen (docs/MCP.md "Admin gate"): an AI
 * client sends the platform admin here; the API checks the request and
 * describes the client and the admin tools.
 */
export default async function AdminAuthorizePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const sp = await searchParams;
    const req: Record<string, string> = {};
    for (const k of PARAMS) {
        const v = sp[k];
        const s = Array.isArray(v) ? v[0] : v;
        if (s) req[k] = s.slice(0, 1000);
    }
    // An ended session signs in again and comes back here.
    await requirePlatformMe({
        next: `/oauth/authorize?${new URLSearchParams(req).toString()}`,
    });
    const t = await getT();
    const request = { client_id: '', ...req } as Request;
    let consent: Schemas['PlatformOAuthConsent'];
    try {
        consent = (
            await papi<Schemas['PlatformOAuthConsent']>(
                '/platform/oauth/consent/preview',
                { method: 'POST', body: request },
            )
        ).data;
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        const back = err.details?.find(
            (d) => d.field === 'redirect_url',
        )?.message;
        return (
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
        );
    }
    return <AdminConsentCard consent={consent} request={request} />;
}
