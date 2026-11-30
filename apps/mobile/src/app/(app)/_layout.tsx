import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { BiometricOffer } from '@/auth/biometric-offer';
import { useLayout } from '@/design/layout';
import { InboxLive } from '@/features/inbox/live';
import { useTheme } from '@/design/theme';
import { AppNavigation } from '@/navigation/app-navigation';
import { APP_ROUTES } from '@/navigation/app-routes';
import { usePushRouting } from '@/notifications/routing';
import { OutboxRunner } from '@/outbox/runner';
import { RealtimeProvider } from '@/realtime/realtime';
import { useWorkspaces } from '@/workspace/workspaces';

export const unstable_settings = { anchor: 'inbox' };

function Shell() {
    const { navigation } = useLayout();
    const { colors } = useTheme();
    usePushRouting();
    return (
        <RealtimeProvider>
            <OutboxRunner />
            <InboxLive />
            <BiometricOffer />
            <Tabs
                backBehavior="initialRoute"
                tabBar={(props) => <AppNavigation {...props} />}
                screenOptions={{
                    headerShown: false,
                    tabBarPosition: navigation === 'tabs' ? 'bottom' : 'left',
                    sceneStyle: { backgroundColor: colors.background },
                }}
            >
                {APP_ROUTES.map((name) => (
                    <Tabs.Screen key={name} name={name} />
                ))}
            </Tabs>
        </RealtimeProvider>
    );
}

/**
 * The signed-in shell: every module is a tab of one navigator, inside the
 * active workspace's realtime connection and message outbox. A workspace
 * whose session ended goes back to sign-in.
 */
export default function AppLayout() {
    const { active } = useWorkspaces();
    if (!active) return <Redirect href="/welcome" />;
    if (!active.signedIn)
        return (
            <Redirect
                href={{
                    pathname: '/sign-in',
                    params: { origin: active.origin },
                }}
            />
        );
    return <Shell key={active.id} />;
}
