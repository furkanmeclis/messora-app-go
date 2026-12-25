import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import type { Translate } from '@/i18n/translate';
import { api, ApiError } from '@/lib/server/api';
import { errorMessage } from '@/lib/server/actions';
import { getAppearance } from '@/lib/server/appearance';
import { can, requireMe } from '@/lib/server/auth';
import {
    firstSteps,
    firstStepsCookie,
    type FirstStepsState,
} from '@/lib/first-steps';
import type { Me, Schemas } from '@/lib/types';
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
 * The first steps, for the owner of a company that has not run a campaign
 * yet; null for everyone else. A step that cannot be read counts as done.
 */
async function loadFirstSteps(me: Me): Promise<FirstStepsState | null> {
    if (
        me.user.role.key !== 'owner' ||
        me.support ||
        me.tenant?.plan?.read_only
    )
        return null;
    if ((await cookies()).has(firstStepsCookie(me.tenant?.id ?? '')))
        return null;
    const count = (path: string) =>
        api<unknown[]>(path).then(
            (r) => r.data.length,
            () => 2,
        );
    // The last step: a company that has campaigns needs no list.
    const campaigns = await count('/campaigns?limit=1');
    if (campaigns > 0) return null;
    const [phones, conversations, contacts, users, invitations] =
        await Promise.all([
            api<Schemas['PhoneNumber'][]>('/channels/phone-numbers').then(
                (r) => r.data,
                () => null,
            ),
            count('/conversations?limit=1'),
            count('/contacts?limit=2'),
            count('/users'),
            count('/invitations'),
        ]);
    if (!phones) return null;
    return firstSteps({
        phones,
        conversations,
        contacts,
        people: users + invitations,
        campaigns,
    });
}

/**
 * The workspace home: the figures of a period, what waits for the user,
 * campaigns sending now and Meta's news (home-client.tsx).
 * The health of the installation is not shown to workspaces: it is the
 * platform admin panel's (System health) and, in coarse form, the public
 * status page's.
 */
export default async function OverviewPage() {
    const me = await requireMe();
    const t = await getT();
    const tz = me.user.timezone || 'UTC';
    const isOwner = me.user.role.key === 'owner';

    const q = new URLSearchParams({
        tz,
        sections: 'campaigns,conversations,automations,alerts,pulse',
    });
    const [loaded, appearance, eligible, start] = await Promise.all([
        api<OpsOverview>(`/ops/overview?${q}`).then(
            (r) => ({ overview: r.data, error: null }),
            async (err: unknown) => {
                if (!(err instanceof ApiError)) throw err;
                return { overview: null, error: await errorMessage(err) };
            },
        ),
        getAppearance(),
        sectorEligible(can(me, 'templates.manage')),
        loadFirstSteps(me),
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
            mfaEnabled={me.user.mfa_enabled}
            trialEndsAt={
                isOwner && me.tenant?.plan?.subscription_status === 'trial'
                    ? (me.tenant.plan.trial_ends_at ?? null)
                    : null
            }
            // The owner finishes the setup; a support session does not.
            setupCompleted={
                isOwner && !me.support ? appearance.setup_completed : null
            }
            start={start}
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
            figures={{
                conversations: can(me, 'conversations.read_all'),
                campaigns: can(me, 'campaigns.read'),
            }}
        />
    );
}
