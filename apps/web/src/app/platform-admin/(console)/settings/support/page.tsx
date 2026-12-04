import type { Metadata } from 'next';
import { Settings } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { InboundEmail, Signature } from './inbound-client';
import { CannedResponses, SupportSettingsForm } from './settings-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('support.admin.settings.title') };
}

/** Support categories, SLA targets, closing, limits, notifications, canned responses. */
export default async function SupportSettingsPage() {
    const [t, settings, canned, inbound] = await Promise.all([
        getT(),
        papi<Schemas['SupportSettings']>('/platform/support/settings').then(
            (r) => r.data,
        ),
        papi<Schemas['CannedResponse'][]>(
            '/platform/support/canned-responses',
        ).then((r) => r.data),
        papi<Schemas['SupportInboundStatus']>('/platform/support/inbound').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<Settings />}
                title={t('support.admin.settings.title')}
                description={t('support.admin.settings.description')}
            />
            <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
                <SupportSettingsForm settings={settings} />
                <div className="grid gap-6">
                    <Signature settings={settings} />
                    <CannedResponses canned={canned} />
                </div>
                <div className="xl:col-span-2">
                    <InboundEmail settings={settings} status={inbound} />
                </div>
            </div>
        </>
    );
}
