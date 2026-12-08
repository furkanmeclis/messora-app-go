import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useLayout } from '@/design/layout';
import { useAssistantThreads } from '@/features/assistant/api';
import { AssistantChat } from '@/features/assistant/chat';
import { SUGGESTIONS } from '@/features/assistant/logic';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';

/**
 * An assistant chat (or `new`), over the tabs like a conversation so the
 * composer sits on the keyboard and the screen's bottom edge, not under
 * the tab bar. Wide windows open the module with it beside the list.
 */
export default function AssistantChatRoute() {
    const { id, ask } = useLocalSearchParams<{ id: string; ask?: string }>();
    const { split } = useLayout();
    const t = useT();
    const initial = id === 'new' ? undefined : id;
    // A new chat keeps its screen when it gets an id.
    const [threadId, setThreadId] = useState(initial);
    const threads = useAssistantThreads();
    if (split)
        return (
            <Redirect
                href={{
                    pathname: '/assistant',
                    params: initial ? { c: initial } : {},
                }}
            />
        );
    const title =
        threads.data?.find((th) => th.id === threadId)?.title.trim() ||
        (threadId ? t('assistant.title') : t('assistant.newChat'));
    return (
        <ErrorBoundary>
            <Stack.Screen options={{ title }} />
            <ModuleGate module="assistant">
                <AssistantChat
                    threadId={threadId}
                    ask={
                        initial ? undefined : SUGGESTIONS.find((s) => s === ask)
                    }
                    onThreadCreated={setThreadId}
                />
            </ModuleGate>
        </ErrorBoundary>
    );
}
