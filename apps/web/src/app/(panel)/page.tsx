import type { Metadata } from 'next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { intlLocale } from '@/i18n/config';
import { getLocale, getT } from '@/i18n/server';
import type { Translate } from '@/i18n/translate';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage } from '@/lib/server/actions';
import { getAppearance } from '@/lib/server/appearance';
import { can, requireMe } from '@/lib/server/auth';
import { HomeClient } from './home-client';
import type { OpsOverview } from './ops-actions';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('overview.title') };
}

/** The hour (0–23) now in the time zone; 12 when the zone is unknown. */
function hourIn(timeZone: string, at: Date): number {
    try {
        return Number(
            new Intl.DateTimeFormat('en-GB', {
                hour: 'numeric',
                hourCycle: 'h23',
                timeZone,
            }).format(at),
        );
    } catch {
        return 12;
    }
}

function greeting(t: Translate, hour: number, name: string): string {
    if (hour >= 5 && hour < 12)
        return t('overview.home.greeting.morning', { name });
    if (hour >= 12 && hour < 18)
        return t('overview.home.greeting.afternoon', { name });
    return t('overview.home.greeting.evening', { name });
}

function today(locale: string, timeZone: string, at: Date): string {
    const opts: Intl.DateTimeFormatOptions = {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    };
    try {
        return new Intl.DateTimeFormat(locale, { ...opts, timeZone }).format(
            at,
        );
    } catch {
        return new Intl.DateTimeFormat(locale, opts).format(at);
    }
}

/**
 * Whether the sector-guide row may show: the user can create templates and
 * the workspace has none yet. A failed read shows no row.
 */
async function sectorEligible(manage: boolean): Promise<boolean> {
    if (!manage) return false;
    return api<unknown[]>('/templates')
        .then((r) => r.data.length === 0)
        .catch(() => false);
}

/**
 * The workspace home: what waits for the user, ranked, with the week's
 * figures, then campaigns sending now and Meta's news (home-client.tsx).
 * The health of the installation is not shown to workspaces: it is the
 * platform admin panel's (System health) and, in coarse form, the public
 * status page's.
 */
export default async function OverviewPage() {
    const me = await requireMe();
    const [t, locale] = await Promise.all([getT(), getLocale()]);
    const tz = me.user.timezone || 'UTC';
    const isOwner = me.user.role.key === 'owner';

    const q = new URLSearchParams({
        tz,
        sections: 'campaigns,conversations,automations,alerts,pulse',
    });
    const [loaded, appearance, eligible] = await Promise.all([
        api<OpsOverview>(`/ops/overview?${q}`).then(
            (r) => ({ overview: r.data, error: null }),
            async (err: unknown) => {
                if (!(err instanceof ApiError)) throw err;
                return { overview: null, error: await errorMessage(err) };
            },
        ),
        getAppearance(),
        sectorEligible(can(me, 'templates.manage')),
    ]);
    const { overview } = loaded;
    const firstName = me.user.name.split(' ')[0] ?? '';
    const now = new Date();

    if (!overview) {
        return (
            <Alert variant="destructive">
                <AlertTitle>{t('overview.ops.unavailable')}</AlertTitle>
                <AlertDescription>{loaded.error}</AlertDescription>
            </Alert>
        );
    }
    return (
        <HomeClient
            initial={overview}
            renderedAt={now.getTime()}
            timezone={tz}
            tenantId={me.tenant?.id ?? ''}
            greeting={greeting(t, hourIn(tz, now), firstName)}
            date={today(intlLocale(locale), tz, now)}
            mfaEnabled={me.user.mfa_enabled}
            // The owner finishes the setup; a support session does not.
            setupCompleted={
                isOwner && !me.support ? appearance.setup_completed : null
            }
            sectorEligible={eligible}
            can={{
                channels: can(me, 'channels.read'),
                aiUsage: can(me, 'ai.read'),
                automations: can(me, 'automations.read'),
                templates: can(me, 'templates.read'),
            }}
            perms={{
                pause: can(me, 'campaigns.pause'),
                start: can(me, 'campaigns.start'),
            }}
        />
    );
}
