import { Stack } from 'expo-router';
import { createContext, useContext } from 'react';

import { useTheme } from '@/design/theme';
import { ErrorBoundary } from '@/ui/error-boundary';

/**
 * True inside the More tab's stack: a module's first screen was pushed
 * from More, so `Screen` gives it a back button.
 */
export const PushedModuleContext = createContext(false);

export function usePushedModule(): boolean {
    return useContext(PushedModuleContext);
}

/**
 * The stack inside a module (list → detail). Its screens still draw their
 * own headers (`Screen`), so the native header stays hidden until each
 * module moves to the native kit.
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
