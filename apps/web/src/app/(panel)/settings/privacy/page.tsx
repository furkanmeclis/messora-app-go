import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { DataRequestsPanel } from './privacy-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.privacy.title') };
}

/** Data and privacy: the company's export, anonymization and deletion requests. */
export default async function PrivacySettingsPage() {
    await requirePermission('privacy.manage');
    const [options, requests] = await Promise.all([
        api<Schemas['DataRequestOptions']>('/privacy/data-requests/options'),
        api<Schemas['DataRequest'][]>('/privacy/data-requests'),
    ]);
    return (
        <>
            <SettingsHeading page="privacy" />
            <DataRequestsPanel
                options={options.data}
                requests={requests.data}
            />
        </>
    );
}
