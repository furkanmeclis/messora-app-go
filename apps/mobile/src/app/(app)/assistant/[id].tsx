import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useState } from 'react';

import { useLayout } from '@/design/layout';
import { useAssistantThreads } from '@/features/assistant/api';
import { ChatTitle, RenameSheet } from '@/features/assistant/assistant-screen';
import { AssistantChat } from '@/features/assistant/chat';
import { SUGGESTIONS } from '@/features/assistant/logic';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { ErrorBoundary } from '@/ui/error-boundary';
import { HeaderButton } from '@/ui/kit';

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
    const [renaming, setRenaming] = useState(false);
    if (split)
        return (
            <Redirect
                href={{
                    pathname: '/assistant',
                    params: initial ? { c: initial } : {},
                }}
            />
        );
    const thread = threads.data?.find((th) => th.id === threadId);
    const title =
        thread?.title.trim() ||
        (threadId ? t('assistant.title') : t('assistant.newChat'));
    return (
        <ErrorBoundary>
            <Stack.Screen
                options={
                    thread
                        ? {
                              title,
                              headerTitle: () => (
                                  <ChatTitle thread={thread} title={title} />
                              ),
                              headerRight: () => (
                                  <HeaderButton
                                      testID="assistant-chat-rename"
                                      icon={Pencil}
                                      label={t('assistant.rename')}
                                      onPress={() => setRenaming(true)}
                                  />
                              ),
                          }
                        : { title }
                }
            />
            <ModuleGate module="assistant">
                <AssistantChat
                    threadId={threadId}
                    ask={
                        initial ? undefined : SUGGESTIONS.find((s) => s === ask)
                    }
                    onThreadCreated={setThreadId}
                />
            </ModuleGate>
            <RenameSheet
                thread={renaming ? (thread ?? null) : null}
                onClose={() => setRenaming(false)}
            />
        </ErrorBoundary>
    );
}
