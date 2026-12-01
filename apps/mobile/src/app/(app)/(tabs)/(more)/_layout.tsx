import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { useT } from '@/i18n/i18n';
import { ErrorBoundary } from '@/ui/error-boundary';
import { useStackOptions } from '@/ui/kit';

export const unstable_settings = { anchor: 'more' };

/**
 * The More tab: the module list under a large native title, and every
 * module's screens pushed on top of it in one native stack (the tab bar
 * stays). Modules have no stacks of their own, so the system back button
 * leads from a module's first screen back to More. Each screen sets its
 * own title, large title and header buttons with `<Stack.Screen options>`.
 */
export default function MoreLayout() {
    const t = useT();
    const stack = useStackOptions();
    return (
        <ErrorBoundary>
            <Stack screenOptions={{ ...stack, title: '' }}>
                <Stack.Screen
                    name="more"
                    options={{
                        title: t('nav.more'),
                        headerLargeTitle: Platform.OS === 'ios',
                    }}
                />
            </Stack>
        </ErrorBoundary>
    );
}
