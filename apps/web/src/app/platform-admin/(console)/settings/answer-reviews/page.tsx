import type { Metadata } from 'next';
import { MessageSquareText } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { AnswerReviewsSwitch } from './answer-reviews-switch';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('answerReviews.admin.title') };
}

/** The switch of the answer reviews and the companies with a permit. */
export default async function Page() {
    const [t, r] = await Promise.all([
        getT(),
        papi<Schemas['PlatformAnswerReviews']>('/platform/answer-reviews'),
    ]);
    return (
        <>
            <Heading
                icon={<MessageSquareText />}
                title={t('answerReviews.admin.title')}
                description={t('answerReviews.admin.description')}
            />
            <div className="grid gap-6">
                <AnswerReviewsSwitch settings={r.data} />
            </div>
        </>
    );
}
