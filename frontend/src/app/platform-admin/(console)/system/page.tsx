import type { Metadata } from 'next';
import { HeartPulse } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { RefreshButton } from '@/app/(panel)/refresh-button';
import { Heading } from '../heading';
import { SystemHealthView } from './health-view';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ops.health.title') };
}

/** The installation's health: components, queues, versions, the monitor. */
export default async function SystemHealthPage() {
    const [t, , health] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['PlatformSystemHealth']>('/platform/system/health').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<HeartPulse />}
                title={t('ops.health.title')}
                description={t('ops.health.description')}
                actions={<RefreshButton />}
            />
            <SystemHealthView health={health} />
        </>
    );
}
