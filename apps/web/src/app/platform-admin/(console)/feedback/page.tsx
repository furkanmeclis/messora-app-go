import type { Metadata } from 'next';
import { MessageSquareHeart } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { FeedbackBoard } from './feedback-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('support.admin.feedback.title') };
}

/** The feedback board of every company. */
export default async function FeedbackPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string; rating?: string }>;
}) {
    const sp = await searchParams;
    const q = new URLSearchParams();
    if (sp.status && ['new', 'reviewed', 'converted'].includes(sp.status))
        q.set('status', sp.status);
    if (sp.rating && /^[1-5]$/.test(sp.rating)) q.set('rating', sp.rating);
    const [t, items, settings] = await Promise.all([
        getT(),
        papi<Schemas['PlatformFeedbackItem'][]>(
            `/platform/support/feedback?${q}`,
        ).then((r) => r.data),
        papi<Schemas['SupportSettings']>('/platform/support/settings').then(
            (r) => r.data,
        ),
    ]);
    return (
        <>
            <Heading
                icon={<MessageSquareHeart />}
                title={t('support.admin.feedback.title')}
                description={t('support.admin.feedback.description')}
            />
            <FeedbackBoard
                items={items}
                categories={settings.categories}
                status={q.get('status') ?? 'all'}
            />
        </>
    );
}
