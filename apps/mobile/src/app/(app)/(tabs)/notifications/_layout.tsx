import { Stack } from 'expo-router';

import { ErrorBoundary } from '@/ui/error-boundary';
import { useStackOptions } from '@/ui/kit';

export const unstable_settings = { anchor: 'index' };

/** The notifications tab's native stack: the list and the preferences. */
export default function NotificationsLayout() {
    const stack = useStackOptions();
    return (
        <ErrorBoundary>
            <Stack screenOptions={{ ...stack, title: '' }} />
        </ErrorBoundary>
    );
}
