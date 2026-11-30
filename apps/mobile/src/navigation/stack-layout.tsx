import { Stack } from 'expo-router';

import { useTheme } from '@/design/theme';
import { ErrorBoundary } from '@/ui';

/**
 * The stack inside a tab (list → detail on phones). Headers are drawn by
 * each screen (Screen with onBack), so the native header stays hidden.
 */
export function TabStack() {
    const { colors } = useTheme();
    return (
        <ErrorBoundary>
            <Stack
                screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.background },
                }}
            />
        </ErrorBoundary>
    );
}
