import { Stack } from 'expo-router';

import { ErrorBoundary } from '@/ui/error-boundary';
import { sidebarInsetLayout, useStackOptions } from '@/ui/kit';

/** The inbox tab's stack: the list under a native large title. */
export default function InboxLayout() {
    const stack = useStackOptions();
    return (
        <ErrorBoundary>
            <Stack screenLayout={sidebarInsetLayout} screenOptions={stack} />
        </ErrorBoundary>
    );
}
