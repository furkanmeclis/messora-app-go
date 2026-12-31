import { Stack } from 'expo-router';

import { ErrorBoundary } from '@/ui/error-boundary';
import { sidebarInsetLayout, useStackOptions } from '@/ui/kit';

export const unstable_settings = { anchor: 'index' };

/** Ora's tab: the chats; a chat itself covers the tabs. */
export default function AssistantLayout() {
    const stack = useStackOptions();
    return (
        <ErrorBoundary>
            <Stack
                screenLayout={sidebarInsetLayout}
                screenOptions={{ ...stack, title: '' }}
            />
        </ErrorBoundary>
    );
}
