import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { ReferralsPanel } from './referrals-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.referrals.title') };
}

/** Referrals: the invitation link, the companies invited and the rewards. */
export default async function ReferralsSettingsPage() {
    await requirePermission('settings.read');
    const overview = await api<Schemas['ReferralOverview']>('/referrals');
    // The page exists only while the invite programme runs.
    if (!overview.data.enabled) redirect('/settings/billing');
    return (
        <>
            <SettingsHeading page="referrals" />
            <ReferralsPanel overview={overview.data} />
        </>
    );
}
