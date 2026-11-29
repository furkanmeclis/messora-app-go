import type { Metadata } from 'next';
import { BellRing } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { AlertSettingsForm } from './alerts-form';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ops.alerts.title') };
}

/** Alert recipients and rules, quiet hours, cooldown and monitor targets. */
export default async function AlertsPage() {
    const [t, me, settings, events] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['AlertSettingsView']>('/platform/alerts').then(
            (r) => r.data,
        ),
        papi<Schemas['AlertEvent'][]>('/platform/alerts/events?limit=50').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<BellRing />}
                title={t('ops.alerts.title')}
                description={t('ops.alerts.description')}
            />
            <AlertSettingsForm
                settings={settings}
                events={events}
                defaultTestTo={me.admin.email}
            />
        </>
    );
}
