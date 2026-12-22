import type { Metadata } from 'next';
import { MessageSquareHeart } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { RATING_EMOJI } from '@/lib/support';
import { FilterSelect } from '../admin-table';
import { AdminListPage } from '../list-page';
import { FeedbackBoard } from './feedback-client';

const STATUSES = ['new', 'reviewed', 'converted'] as const;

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
    if (sp.status && (STATUSES as readonly string[]).includes(sp.status))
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
        <AdminListPage
            icon={<MessageSquareHeart />}
            title={t('support.admin.feedback.title')}
            description={t('support.admin.feedback.description')}
            filters={{
                chips: {
                    allLabel: t('support.admin.feedback.all'),
                    chips: STATUSES.map((s) => ({
                        value: s,
                        label: t(`support.admin.feedback.status.${s}`),
                        tone:
                            s === 'new'
                                ? 'warn'
                                : s === 'converted'
                                  ? 'good'
                                  : 'muted',
                    })),
                },
                selects: (
                    <FilterSelect
                        param="rating"
                        label={t('support.admin.feedback.anyRating')}
                        options={[5, 4, 3, 2, 1].map((n) => ({
                            value: String(n),
                            label: `${RATING_EMOJI[n - 1]} ${n}`,
                        }))}
                    />
                ),
                selectParams: ['rating'],
            }}
        >
            <FeedbackBoard items={items} categories={settings.categories} />
        </AdminListPage>
    );
}
