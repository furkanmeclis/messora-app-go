import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { connectAddress, connectRequest } from '@/lib/clickfix';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage } from '@/lib/server/actions';
import { can, requireMe } from '@/lib/server/auth';
import { myMemberships } from '@/lib/server/memberships';
import type { Schemas } from '@/lib/types';
import { AuthCard, AuthShell } from '../../(auth)/_components/shell';
import { ConnectCard } from './connect-card';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return {
        title: t('clickfix.connect.metaTitle'),
        // The address holds the request: it goes to nobody else.
        referrer: 'no-referrer',
    };
}

/**
 * Where ClickFix sends the member to connect Messora (docs/CLICKFIX.md §2):
 * the API checks the request; the member chooses the workspace and the
 * numbers. A wrong request ends here and never redirects.
 */
export default async function ConnectClickfixPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const me = await requireMe();
    const t = await getT();
    const request = connectRequest(await searchParams);
    const memberships = me.support ? [] : await myMemberships();
    const here = connectAddress(request);
    const others = memberships
        .filter((m) => !m.current)
        .map((m) => ({
            id: m.tenant.id,
            name: m.tenant.name,
            href: `/auth/switch?to=${m.tenant.id}&next=${encodeURIComponent(here)}`,
        }));
    const refused = (message: string) => (
        <AuthShell>
            <AuthCard
                icon={CircleAlert}
                tone="danger"
                title={t('clickfix.connect.errorTitle')}
                description={message}
            >
                <div
                    className="mt-6 flex flex-wrap gap-2"
                    data-testid="clickfix-connect-error"
                >
                    {others.map((o) => (
                        <Button key={o.id} variant="outline" asChild>
                            <a href={o.href}>{o.name}</a>
                        </Button>
                    ))}
                    <Button variant="outline" asChild>
                        <Link href="/">{t('clickfix.connect.toPanel')}</Link>
                    </Button>
                </div>
            </AuthCard>
        </AuthShell>
    );
    if (!can(me, 'extensions.manage'))
        return refused(t('clickfix.connect.noPermission'));
    let consent: Schemas['ClickfixConsent'];
    try {
        consent = (
            await api<Schemas['ClickfixConsent']>('/clickfix/connect/preview', {
                method: 'POST',
                body: request,
            })
        ).data;
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        return refused(await errorMessage(err));
    }
    return (
        <AuthShell>
            <ConnectCard consent={consent} request={request} others={others} />
        </AuthShell>
    );
}
