import type { Metadata } from 'next';
import { Gift } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import {
    REFERRAL_STATUSES,
    REFERRAL_TABS,
    type ReferralTab,
} from '@/lib/referrals';
import {
    ReferralSelects,
    ReferralStats,
    ReferralViews,
    ReferralsAdmin,
} from './referrals-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('referrals.admin.title') };
}

/** The referral programme: review queue, referrals, rewards, codes, settings. */
export default async function ReferralsPage({
    searchParams,
}: {
    searchParams: Promise<{
        tab?: string;
        status?: string;
        q?: string;
        flagged?: string;
    }>;
}) {
    const sp = await searchParams;
    const tab: ReferralTab = (REFERRAL_TABS as readonly string[]).includes(
        sp.tab ?? '',
    )
        ? (sp.tab as ReferralTab)
        : 'review';
    const q = new URLSearchParams({ limit: '500' });
    const search = sp.q?.trim().slice(0, 100) ?? '';
    if (search) q.set('q', search);
    if (tab === 'review') q.set('status', 'review');
    if (
        tab === 'all' &&
        sp.status &&
        (REFERRAL_STATUSES as readonly string[]).includes(sp.status)
    )
        q.set('status', sp.status);
    if (tab === 'all' && sp.flagged === '1') q.set('flagged', 'true');
    const [t, stats, settings, referrals, rewards, codes, plans, extensions] =
        await Promise.all([
            getT(),
            papi<Schemas['ReferralStats']>('/platform/referrals/stats').then(
                (r) => r.data,
            ),
            papi<Schemas['ReferralSettings']>(
                '/platform/referrals/settings',
            ).then((r) => r.data),
            tab === 'review' || tab === 'all'
                ? papi<Schemas['PlatformReferral'][]>(
                      `/platform/referrals?${q}`,
                  ).then((r) => r.data)
                : Promise.resolve([]),
            tab === 'rewards'
                ? papi<Schemas['PlatformReferralReward'][]>(
                      '/platform/referrals/rewards?limit=500',
                  ).then((r) => r.data)
                : Promise.resolve([]),
            tab === 'codes'
                ? papi<Schemas['PlatformReferralCode'][]>(
                      `/platform/referrals/codes?${new URLSearchParams(search ? { q: search, limit: '500' } : { limit: '500' })}`,
                  ).then((r) => r.data)
                : Promise.resolve([]),
            tab === 'settings'
                ? papi<Schemas['PlatformEntitlementCatalogue']>(
                      '/platform/entitlements/catalogue',
                  ).then((r) =>
                      r.data.features
                          .filter((f) => f.status === 'available')
                          .map((f) => f.key),
                  )
                : Promise.resolve([] as string[]),
            tab === 'settings'
                ? papi<Schemas['PlatformExtension'][]>(
                      '/platform/extensions',
                  ).then((r) =>
                      r.data.map((e) => ({ key: e.key, name: e.name })),
                  )
                : Promise.resolve([]),
        ]);
    return (
        <AdminListPage
            icon={<Gift />}
            title={t('referrals.admin.title')}
            description={t('referrals.admin.description')}
            intro={
                <div className="grid gap-6">
                    <ReferralStats stats={stats} />
                    <ReferralViews tab={tab} review={stats.review} />
                </div>
            }
            filters={
                tab === 'all'
                    ? {
                          search: {
                              placeholder: t('referrals.admin.filters.search'),
                          },
                          selects: <ReferralSelects />,
                          selectParams: ['status', 'flagged'],
                      }
                    : tab === 'codes'
                      ? {
                            search: {
                                placeholder: t(
                                    'referrals.admin.filters.search',
                                ),
                            },
                        }
                      : undefined
            }
        >
            <ReferralsAdmin
                tab={tab}
                settings={settings}
                referrals={referrals}
                rewards={rewards}
                codes={codes}
                features={plans}
                extensions={extensions}
            />
        </AdminListPage>
    );
}
