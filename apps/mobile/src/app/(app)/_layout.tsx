import { Redirect, Stack } from 'expo-router';

import { BiometricOffer } from '@/auth/biometric-offer';
import { PasskeyOffer } from '@/auth/passkey-offer';
import { FeedbackEngine } from '@/features/feedback/engine';
import { InAppMessageBanner } from '@/features/inbox/in-app-banner';
import { InboxLive } from '@/features/inbox/live';
import { ColleagueQuestions } from '@/features/colleague-questions/colleague-questions';
import { Greeting } from '@/features/routines/greeting';
import { TeamQuestions } from '@/features/team-questions/team-questions';
import { useT } from '@/i18n/i18n';
import { usePushRouting } from '@/notifications/routing';
import { OutboxRunner } from '@/outbox/runner';
import { RealtimeProvider } from '@/realtime/realtime';
import { useStackOptions } from '@/ui/kit';
import { useLogoRefresh } from '@/workspace/brand';
import { useWorkspaces } from '@/workspace/workspaces';

export const unstable_settings = { anchor: '(tabs)' };

function Shell() {
    const t = useT();
    const stack = useStackOptions();
    usePushRouting();
    useLogoRefresh();
    return (
        <RealtimeProvider>
            <OutboxRunner />
            <InboxLive />
            <BiometricOffer />
            <PasskeyOffer />
            <Stack screenOptions={stack}>
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                {/* A conversation covers the tab bar, as in WhatsApp. */}
                <Stack.Screen name="inbox/[id]" options={{ title: '' }} />
                <Stack.Screen
                    name="inbox/info"
                    options={{ title: t('inbox.info.title') }}
                />
                <Stack.Screen
                    name="inbox/new"
                    options={{ title: t('inbox.new.title') }}
                />
                {/* The assistant's and support's chats cover it too. */}
                <Stack.Screen name="assistant/[id]" options={{ title: '' }} />
                <Stack.Screen
                    name="assistant/file/[id]"
                    options={{ title: '' }}
                />
                <Stack.Screen
                    name="assistant/routines"
                    options={{ title: t('routines.title') }}
                />
                <Stack.Screen
                    name="assistant/settings"
                    options={{ title: t('routines.personal.title') }}
                />
                <Stack.Screen name="support/[id]" options={{ title: '' }} />
                {/* So do the notifications: the bell's place for everyone. */}
                <Stack.Screen
                    name="notifications/index"
                    options={{ title: t('notifications.title') }}
                />
                <Stack.Screen
                    name="notifications/preferences"
                    options={{ title: '' }}
                />
            </Stack>
            <FeedbackEngine />
            <TeamQuestions />
            <ColleagueQuestions />
            <Greeting />
            <InAppMessageBanner />
        </RealtimeProvider>
    );
}

/**
 * The signed-in shell: the native tabs and the screens that cover them
 * (a conversation and its contact panel), inside the active workspace's
 * realtime connection and message outbox. A workspace whose session ended
 * goes back to sign-in.
 */
export default function AppLayout() {
    const { active } = useWorkspaces();
    if (!active) return <Redirect href="/sign-in" />;
    if (!active.signedIn)
        return (
            <Redirect
                href={{
                    pathname: '/sign-in',
                    params: { origin: active.origin },
                }}
            />
        );
    return <Shell key={active.id} />;
}
