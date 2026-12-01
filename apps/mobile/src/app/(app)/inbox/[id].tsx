import { Redirect, useLocalSearchParams } from 'expo-router';

import { useLayout } from '@/design/layout';
import { ConversationView } from '@/features/inbox/conversation-view';
import { ErrorBoundary } from '@/ui/error-boundary';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A conversation (list taps, deep links, push, search), over the tabs.
 * Wide windows open the inbox with it selected beside the list instead.
 */
export default function Conversation() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { split } = useLayout();
    const valid = typeof id === 'string' && UUID.test(id);
    if (!valid) return <Redirect href="/inbox" />;
    if (split)
        return <Redirect href={{ pathname: '/inbox', params: { c: id } }} />;
    return (
        <ErrorBoundary>
            <ConversationView id={id} native />
        </ErrorBoundary>
    );
}
