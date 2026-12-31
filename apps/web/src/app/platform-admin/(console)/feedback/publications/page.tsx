import type { Metadata } from 'next';
import { Quote } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../../list-page';
import { PublicationsTable } from './publications-client';

type Item = Schemas['PlatformFeedbackPublication'];

const STATES = [
    'ready',
    'published',
    'to_remove',
    'removed',
    'withdrawn',
] as const satisfies Schemas['FeedbackPublicationState'][];
const TONES = {
    ready: 'default',
    published: 'good',
    to_remove: 'bad',
    removed: 'muted',
    withdrawn: 'muted',
} as const;

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('feedback.admin.publications.title') };
}

/** Texts people allowed Messora to publish, and those that must go. */
export default async function FeedbackPublicationsPage({
    searchParams,
}: {
    searchParams: Promise<{ state?: string }>;
}) {
    const sp = await searchParams;
    const [t, all] = await Promise.all([
        getT(),
        papi<Item[]>('/platform/feedback/publications').then((r) => r.data),
    ]);
    const state = STATES.find((s) => s === (sp.state ?? 'ready'));
    return (
        <AdminListPage
            icon={<Quote />}
            title={t('feedback.admin.publications.title')}
            description={t('feedback.admin.publications.description')}
            filters={{
                chips: {
                    param: 'state',
                    allValue: 'all',
                    fallback: 'ready',
                    allLabel: t('feedback.admin.publications.all'),
                    chips: STATES.map((s) => ({
                        value: s,
                        label: t(`feedback.admin.publications.state.${s}`),
                        tone: TONES[s],
                        count: all.filter((i) => i.state === s).length,
                    })),
                },
            }}
        >
            <PublicationsTable
                items={state ? all.filter((i) => i.state === state) : all}
            />
        </AdminListPage>
    );
}
