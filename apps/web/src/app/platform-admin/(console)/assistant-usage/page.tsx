import type { Metadata } from 'next';
import { Bot } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { AssistantUsageTable } from './usage-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('assistant.admin.title') };
}

const PERIODS = [7, 30, 90] as const;

/** The in-panel assistant's use per workspace (Phase 18 P11). */
export default async function AssistantUsagePage({
    searchParams,
}: {
    searchParams: Promise<{ days?: string }>;
}) {
    const raw = Number((await searchParams).days);
    const days = PERIODS.includes(raw as (typeof PERIODS)[number]) ? raw : 30;
    const [t, rows] = await Promise.all([
        getT(),
        papi<Schemas['PlatformAssistantUsage'][]>(
            `/platform/assistant/usage?days=${days}`,
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<Bot />}
                title={t('assistant.admin.title')}
                description={t('assistant.admin.description')}
            />
            <AssistantUsageTable
                rows={rows}
                days={days}
                periods={[...PERIODS]}
            />
        </>
    );
}
