import type { Metadata } from 'next';
import { MessageSquareHeart } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../../heading';
import { QuestionSets, Switches } from './settings-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('feedback.admin.tabs.settings') };
}

/** What the feedback engine asks, and in which words. */
export default async function FeedbackSettingsPage() {
    const [t, settings, sets] = await Promise.all([
        getT(),
        papi<Schemas['PlatformFeedbackSettings']>(
            '/platform/feedback/settings',
        ).then((r) => r.data),
        papi<Schemas['PlatformFeedbackQuestionSet'][]>(
            '/platform/feedback/question-sets',
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<MessageSquareHeart />}
                title={t('support.admin.feedback.title')}
                description={t('feedback.admin.settings.description')}
            />
            <div className="grid gap-8">
                <Switches settings={settings} />
                <QuestionSets sets={sets} />
            </div>
        </>
    );
}
