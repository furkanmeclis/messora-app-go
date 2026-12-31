import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { PreferencesForm } from './prefs-form';
import { PushCard } from './push-card';
import { FeedbackCard } from './feedback-card';
import { ColleagueQuestionsSetting } from '@/components/colleague-questions/setting';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('notifications.prefs.title') };
}

/** Account → Notifications: which events reach the person, and how. */
export default async function NotificationSettingsPage() {
    const t = await getT();
    const [prefs, devices, phones, feedback, permissions, questions] =
        await Promise.all([
            api<Schemas['NotificationPreferences']>(
                '/me/notification-preferences',
            ),
            api<Schemas['PushSubscriptionList']>('/me/push-subscriptions'),
            api<Schemas['MobileDevice'][]>('/me/devices'),
            api<Schemas['FeedbackState']>('/feedback'),
            // A support access session has none of its own (403).
            api<Schemas['FeedbackPermission'][]>('/feedback/permissions').then(
                (r) => r.data,
                () => [],
            ),
            api<Schemas['ColleagueQuestionSettings']>(
                '/colleague-questions/settings',
            ).then(
                (r) => r.data,
                () => null,
            ),
        ]);
    return (
        <>
            <PageHeading
                title={t('notifications.prefs.title')}
                description={t('notifications.prefs.description')}
            />
            <div className="grid max-w-4xl gap-6">
                <PreferencesForm
                    prefs={prefs.data}
                    mobileDevices={phones.data.filter((d) => d.push).length}
                />
                <PushCard devices={devices.data} />
                {questions && (
                    <ColleagueQuestionsSetting
                        takes={questions.takes_questions}
                    />
                )}
                {(feedback.data.enabled || permissions.length > 0) && (
                    <FeedbackCard
                        state={feedback.data}
                        permissions={permissions}
                    />
                )}
            </div>
        </>
    );
}
