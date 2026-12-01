import { Stack } from 'expo-router';

import { useT } from '@/i18n/i18n';
import { MORE_ROUTES } from '@/navigation/app-routes';
import { PushedModuleContext } from '@/navigation/stack-layout';
import { ErrorBoundary } from '@/ui/error-boundary';
import { useStackOptions } from '@/ui/kit';

export const unstable_settings = { anchor: 'more' };

/**
 * The More tab: the module list with a large native title, and every
 * other module pushed on top of it (the tab bar stays).
 */
export default function MoreLayout() {
    const t = useT();
    const stack = useStackOptions();
    return (
        <ErrorBoundary>
            <PushedModuleContext.Provider value>
                <Stack screenOptions={{ ...stack, headerShown: false }}>
                    <Stack.Screen
                        name="more"
                        options={{
                            headerShown: true,
                            title: t('nav.more'),
                            headerLargeTitle: true,
                        }}
                    />
                    {MORE_ROUTES.filter((r) => r !== 'more').map((r) => (
                        <Stack.Screen key={r} name={r} />
                    ))}
                </Stack>
            </PushedModuleContext.Provider>
        </ErrorBoundary>
    );
}
