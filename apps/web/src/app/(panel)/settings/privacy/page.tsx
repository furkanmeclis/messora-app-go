import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { ContactExports } from './contact-exports';
import { DataRequestsPanel } from './privacy-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.privacy.title') };
}

/** Data and privacy: the company's export, anonymization and deletion requests. */
export default async function PrivacySettingsPage() {
    await requirePermission('privacy.manage');
    const [options, requests, exports] = await Promise.all([
        api<Schemas['DataRequestOptions']>('/privacy/data-requests/options'),
        api<Schemas['DataRequest'][]>('/privacy/data-requests'),
        api<Schemas['ContactDataExport'][]>('/privacy/contact-exports'),
    ]);
    return (
        <>
            <SettingsHeading page="privacy" />
            <DataRequestsPanel
                options={options.data}
                requests={requests.data}
            />
            <ContactExports exports={exports.data} />
        </>
    );
}
