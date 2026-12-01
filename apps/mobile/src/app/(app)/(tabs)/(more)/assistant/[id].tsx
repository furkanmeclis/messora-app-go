import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useLayout } from '@/design/layout';
import { useAssistantThreads } from '@/features/assistant/api';
import { AssistantScreen } from '@/features/assistant/assistant-screen';
import { AssistantChat } from '@/features/assistant/chat';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';

/** A chat (or `new`): its own screen on phones, the split view on tablets. */
export default function AssistantChatRoute() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { split } = useLayout();
    const t = useT();
    const initial = id === 'new' ? undefined : id;
    // A new chat keeps its screen when it gets an id.
    const [threadId, setThreadId] = useState(initial);
    const threads = useAssistantThreads();
    const title =
        threads.data?.find((th) => th.id === threadId)?.title.trim() ||
        (threadId ? t('assistant.title') : t('assistant.newChat'));
    return (
        <ModuleGate module="assistant">
            {split ? (
                <AssistantScreen initialId={initial} />
            ) : (
                <>
                    <Stack.Screen options={{ title }} />
                    <AssistantChat
                        threadId={threadId}
                        onThreadCreated={setThreadId}
                    />
                </>
            )}
        </ModuleGate>
    );
}
