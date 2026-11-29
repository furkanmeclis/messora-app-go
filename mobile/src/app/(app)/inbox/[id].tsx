import { useLocalSearchParams, useRouter } from 'expo-router';

import { useLayout } from '@/design/layout';
import { ConversationView } from '@/features/inbox/conversation-view';
import { InboxScreen } from '@/features/inbox/inbox-screen';
import { ErrorBoundary } from '@/ui';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A conversation (deep links, push, search). Phones show it on its own;
 * wide windows open the inbox with it selected.
 */
export default function Conversation() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { split } = useLayout();
    const valid = typeof id === 'string' && UUID.test(id);
    if (!valid || split)
        return <InboxScreen initialId={valid ? id : undefined} />;
    return (
        <ErrorBoundary>
            <ConversationView
                id={id}
                onBack={() =>
                    router.canGoBack()
                        ? router.back()
                        : router.replace('/inbox')
                }
            />
        </ErrorBoundary>
    );
}
