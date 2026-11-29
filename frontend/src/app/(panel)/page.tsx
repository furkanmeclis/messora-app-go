import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage } from '@/lib/server/actions';
import { can, requireMe } from '@/lib/server/auth';
import type { Settings } from '@/lib/types';
import { isIndustry, type Industry } from '@/lib/sector-guide';
import { SectorGuideCard } from '@/components/sector-guide';
import { OpsCenter } from './ops-center';
import type { OpsOverview } from './ops-actions';
import { PageHeading } from './panel-header';

/** The workspace's sector for the guide card (null when unknown). */
async function sectorOf(canRead: boolean): Promise<Industry | null> {
    if (!canRead) return null;
    const s = await api<Settings>('/settings')
        .then((r) => r.data)
        .catch(() => null);
    return isIndustry(s?.industry) ? s.industry : null;
}

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('overview.title') };
}

/**
 * The operations center: what needs attention now, live (ops-center.tsx).
 * The health of the installation is not shown to workspaces: it is the
 * platform admin panel's (System health) and, in coarse form, the public
 * status page's.
 */
export default async function OverviewPage() {
    const me = await requireMe();
    const t = await getT();
    const tz = me.user.timezone || 'UTC';

    let overview: OpsOverview | null = null;
    let loadError: string | null = null;
    try {
        overview = (
            await api<OpsOverview>(`/ops/overview?tz=${encodeURIComponent(tz)}`)
        ).data;
    } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        loadError = await errorMessage(err);
    }
    const firstName = me.user.name.split(' ')[0] ?? '';

    return (
        <>
            <PageHeading
                title={t('overview.welcome', { name: firstName })}
                description={t('overview.description')}
            />

            {!me.user.mfa_enabled && (
                <Alert className="mb-6">
                    <ShieldAlert />
                    <AlertTitle>{t('overview.protect.title')}</AlertTitle>
                    <AlertDescription>
                        <p>{t('overview.protect.body')}</p>
                        <Button asChild size="sm" className="mt-2">
                            <Link href="/account/security">
                                {t('overview.protect.action')}
                            </Link>
                        </Button>
                    </AlertDescription>
                </Alert>
            )}

            {can(me, 'templates.manage') && (
                <div className="mb-6">
                    <SectorGuideCard
                        industry={await sectorOf(can(me, 'settings.read'))}
                    />
                </div>
            )}

            {loadError && (
                <Alert variant="destructive" className="mb-6">
                    <AlertTitle>{t('overview.ops.unavailable')}</AlertTitle>
                    <AlertDescription>{loadError}</AlertDescription>
                </Alert>
            )}

            {overview && (
                <OpsCenter
                    initial={overview}
                    userId={me.user.id}
                    timezone={tz}
                    perms={{
                        pause: can(me, 'campaigns.pause'),
                        start: can(me, 'campaigns.start'),
                        reply: can(me, 'conversations.reply'),
                        assign: can(me, 'conversations.assign'),
                        automations: can(me, 'automations.read'),
                        channels: can(me, 'channels.read'),
                        aiUsage: can(me, 'ai.read'),
                    }}
                />
            )}
        </>
    );
}
