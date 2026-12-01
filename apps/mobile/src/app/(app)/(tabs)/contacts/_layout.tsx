import { Stack } from 'expo-router';

import { ErrorBoundary } from '@/ui/error-boundary';
import { useStackOptions } from '@/ui/kit';

export const unstable_settings = { anchor: 'index' };

/** The contacts tab's native stack: the list, a contact, new and edit. */
export default function ContactsLayout() {
    const stack = useStackOptions();
    return (
        <ErrorBoundary>
            <Stack screenOptions={{ ...stack, title: '' }} />
        </ErrorBoundary>
    );
}
