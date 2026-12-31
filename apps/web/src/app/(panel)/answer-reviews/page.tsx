import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';
import {
    reviewsShown,
    viewOf,
    viewsOf,
    type AnswerReview,
    type AnswerReviewTopic,
} from '@/lib/answer-reviews';
import { answerReviewState } from '@/lib/server/answer-reviews';
import { api } from '@/lib/server/api';
import { requireMe } from '@/lib/server/auth';
import { PageHeading } from '../panel-header';
import { About } from './about';
import { MyReviews } from './my-reviews';
import { Objections } from './objections';
import { ReviewSettings } from './review-settings';
import { ReviewTabs } from './review-tabs';
import { Topics } from './topics';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('answerReviews.title') };
}

/** Reviews of the team's answers (docs/ANSWER_REVIEWS.md): the member's own,
 * the topics, the objections and the switches. */
export default async function AnswerReviewsPage({
    searchParams,
}: {
    searchParams: Promise<{ view?: string }>;
}) {
    const [me, sp, t] = await Promise.all([requireMe(), searchParams, getT()]);
    const state = await answerReviewState(me);
    if (!state || !reviewsShown(state)) notFound();
    const view = viewOf(state, sp.view);
    return (
        <>
            <PageHeading
                title={t('answerReviews.title')}
                description={t('answerReviews.description')}
            />
            <ReviewTabs view={view} views={viewsOf(state)} state={state} />
            <div className="grid max-w-3xl gap-6">
                {view === 'mine' && <Mine enabled={state.enabled} />}
                {view === 'topics' && <TopicList managers={state.managers} />}
                {view === 'objections' && <ObjectionList />}
                {view === 'settings' && <ReviewSettings state={state} />}
                {(view === 'mine' || view === 'settings') && (
                    <About state={state} />
                )}
            </div>
        </>
    );
}

async function Mine({ enabled }: { enabled: boolean }) {
    const r = await api<AnswerReview[]>('/answer-reviews');
    return (
        <MyReviews
            // New rows (a new visit) start over.
            key={r.data[0]?.id ?? ''}
            rows={r.data}
            next={r.nextCursor}
            enabled={enabled}
        />
    );
}

async function TopicList({ managers }: { managers: boolean }) {
    const r = await api<AnswerReviewTopic[]>('/answer-reviews/topics');
    return <Topics topics={r.data} managers={managers} />;
}

async function ObjectionList() {
    const r = await api<AnswerReview[]>('/answer-reviews/objections');
    return <Objections rows={r.data} />;
}
