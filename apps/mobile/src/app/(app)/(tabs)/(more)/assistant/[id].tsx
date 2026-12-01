import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { useLayout } from '@/design/layout';
import { AssistantScreen } from '@/features/assistant/assistant-screen';
import { AssistantChat } from '@/features/assistant/chat';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner, Screen } from '@/ui';

/** A chat (or `new`): its own screen on phones, the split view on tablets. */
export default function AssistantChatRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const t = useT();
    const initial = id === 'new' ? undefined : id;
    // A new chat keeps its screen when it gets an id.
    const [threadId, setThreadId] = useState(initial);
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/assistant');
    return (
        <ModuleGate module="assistant">
            {split ? (
                <AssistantScreen initialId={initial} />
            ) : (
                <Screen
                    title={t('assistant.title')}
                    onBack={back}
                    scroll={false}
                >
                    <OfflineBanner />
                    <AssistantChat
                        threadId={threadId}
                        onThreadCreated={setThreadId}
                    />
                </Screen>
            )}
        </ModuleGate>
    );
}
