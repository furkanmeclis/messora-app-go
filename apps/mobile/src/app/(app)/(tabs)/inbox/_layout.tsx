import { Stack } from 'expo-router';

import { ErrorBoundary } from '@/ui/error-boundary';
import { useStackOptions } from '@/ui/kit';

/** The inbox tab's stack: the list under a native large title. */
export default function InboxLayout() {
    const stack = useStackOptions();
    return (
        <ErrorBoundary>
            <Stack screenOptions={stack} />
        </ErrorBoundary>
    );
}
