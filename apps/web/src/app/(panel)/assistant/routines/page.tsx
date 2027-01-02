import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { FeatureLockedPage } from '@/components/feature-intro';
import { OraLogo } from '@/components/ora/ora-icon';
import { RoutinesClient } from '@/components/routines/routines-client';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { planHas } from '@/lib/feature-gates';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import { planCatalog } from '@/lib/server/plan-catalog';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('routines.title') };
}

const UUID = /^[0-9a-f-]{36}$/i;

/** What Ora does by itself for the member; ?run= opens a summary. */
export default async function RoutinesPage({
    searchParams,
}: {
    searchParams: Promise<{ run?: string }>;
}) {
    const me = await requireMe();
    const [t, { run }, routines] = await Promise.all([
        getT(),
        searchParams,
        api<Schemas['AssistantRoutine'][]>('/assistant/routines'),
    ]);
    // Without Ora in the plan nothing runs; what is there can be deleted.
    if (!planHas(me, 'ai_assistant') && routines.data.length === 0)
        return (
            <FeatureLockedPage
                feature="ai_assistant"
                plans={await planCatalog()}
                states={me.tenant?.plan?.extensions}
            />
        );
    const [options, shown] = await Promise.all([
        api<Schemas['AssistantRoutineOptions']>('/assistant/routines/options'),
        run && UUID.test(run)
            ? api<Schemas['AssistantRoutineRun']>(
                  `/assistant/routine-runs/${run}`,
              ).then(
                  (r) => r.data,
                  () => null,
              )
            : null,
    ]);
    return (
        <>
            <PageHeading
                icon={<OraLogo />}
                title={t('routines.title')}
                description={t('routines.subtitle')}
                actions={
                    <Button asChild variant="outline">
                        <Link href="/assistant">
                            <ArrowLeft /> {t('routines.back')}
                        </Link>
                    </Button>
                }
            />
            <RoutinesClient
                key={shown?.id}
                routines={routines.data}
                options={options.data}
                run={shown}
                canAsk={planHas(me, 'ai_assistant')}
            />
        </>
    );
}
