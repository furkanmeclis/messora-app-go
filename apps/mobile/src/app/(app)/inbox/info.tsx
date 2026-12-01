import { Redirect, useLocalSearchParams } from 'expo-router';

import { ContactPanel } from '@/features/inbox/contact-panel';
import { ErrorBoundary } from '@/ui/error-boundary';

/** The contact panel of a conversation (`?id=`), pushed from its header. */
export default function ConversationInfo() {
    const { id } = useLocalSearchParams<{ id: string }>();
    if (typeof id !== 'string' || !id) return <Redirect href="/inbox" />;
    return (
        <ErrorBoundary>
            <ContactPanel id={id} />
        </ErrorBoundary>
    );
}
