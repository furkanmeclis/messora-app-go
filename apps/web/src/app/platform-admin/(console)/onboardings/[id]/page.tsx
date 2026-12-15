import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Workflow } from 'lucide-react';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { OnboardingDetail } from '../onboardings-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('admin.onboardings.title') };
}

export default async function OnboardingPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const t = await getT();
    let o: Schemas['PlatformOnboarding'];
    try {
        o = (
            await papi<Schemas['PlatformOnboarding']>(
                `/platform/tech-provider/onboardings/${encodeURIComponent(id)}`,
            )
        ).data;
    } catch (err) {
        if (
            err instanceof ApiError &&
            (err.status === 404 || err.status === 400)
        )
            notFound();
        throw err;
    }
    return (
        <>
            <Heading
                icon={<Workflow />}
                title={`${o.tenant.name} · ${o.name || o.waba_id}`}
                description={t('admin.onboardings.detailHint', {
                    count: o.timeline?.length ?? 5,
                })}
            />
            <OnboardingDetail o={o} />
        </>
    );
}
