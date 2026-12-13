import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import {
    SafeAreaInsetsContext,
    useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { SidebarInset } from '@/ui/kit/sidebar-inset';

function Probe() {
    const insets = useSafeAreaInsets();
    return (
        <Text testID="probe">{`${insets.top} ${insets.left} ${insets.right}`}</Text>
    );
}

it('pads a tab screen by the sidebar and hands the children zero sides', async () => {
    // The tab's own provider: a 320 pt sidebar on the left (iPad, landscape).
    await render(
        <SafeAreaInsetsContext.Provider
            value={{ top: 24, bottom: 20, left: 320, right: 0 }}
        >
            <SidebarInset>
                <Probe />
            </SidebarInset>
        </SafeAreaInsetsContext.Provider>,
    );
    const probe = screen.getByTestId('probe');
    expect(probe).toHaveTextContent('24 0 0');
    expect(JSON.stringify(screen.toJSON())).toContain('"paddingLeft":320');
});
