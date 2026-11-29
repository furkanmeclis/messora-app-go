import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { AppNavigation } from '@/navigation/app-navigation';
import { useWorkspaces } from '@/workspace/workspaces';

export const unstable_settings = { initialRouteName: 'inbox' };

/** The signed-in shell: every module is a tab of one navigator. */
export default function AppLayout() {
    const { active } = useWorkspaces();
    const { navigation } = useLayout();
    const { colors } = useTheme();
    if (!active) return <Redirect href="/welcome" />;
    return (
        <Tabs
            tabBar={(props) => <AppNavigation {...props} />}
            screenOptions={{
                headerShown: false,
                tabBarPosition: navigation === 'tabs' ? 'bottom' : 'left',
                sceneStyle: { backgroundColor: colors.background },
            }}
        />
    );
}
