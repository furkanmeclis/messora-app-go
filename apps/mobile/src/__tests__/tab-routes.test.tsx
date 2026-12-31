import { act, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

// The real router on the signed-in shell's shape: which address opens which
// screen with and without Ora's tab. (The bar itself: tabs.test.tsx.)
let mockOra = true;

const page = (name: string) =>
    function Page() {
        return <Text testID="page">{name}</Text>;
    };
const plain = () => <Stack />;

function Tabs() {
    return (
        <NativeTabs>
            <NativeTabs.Trigger name="inbox" />
            <Stack.Protected guard={mockOra} redirectTo="/ora">
                <NativeTabs.Trigger name="assistant" />
            </Stack.Protected>
            <Stack.Protected guard={!mockOra} redirectTo="/notifications">
                <NativeTabs.Trigger name="alerts" />
            </Stack.Protected>
            <NativeTabs.Trigger name="(more)" />
        </NativeTabs>
    );
}

const open = (initialUrl: string) =>
    renderRouter(
        {
            _layout: plain,
            '(tabs)/_layout': {
                default: Tabs,
                unstable_settings: { anchor: 'inbox' },
            },
            '(tabs)/inbox/_layout': plain,
            '(tabs)/inbox/index': page('inbox'),
            '(tabs)/assistant/_layout': plain,
            '(tabs)/assistant/index': page('ora'),
            '(tabs)/alerts/_layout': plain,
            '(tabs)/alerts/index': page('alerts'),
            '(tabs)/(more)/_layout': plain,
            '(tabs)/(more)/more': page('more'),
            '(tabs)/(more)/ora': page('ora locked'),
            'assistant/[id]': page('chat'),
            'notifications/index': page('notifications'),
            'notifications/preferences': page('preferences'),
        },
        { initialUrl },
    );
const settle = () => act(async () => undefined);

test.each([
    [true, '/inbox', '/inbox'],
    [true, '/assistant', '/assistant'],
    [true, '/assistant/019a8c2e', '/assistant/019a8c2e'],
    [true, '/notifications', '/notifications'],
    [true, '/notifications/preferences', '/notifications/preferences'],
    [false, '/assistant', '/ora'],
    [false, '/alerts', '/alerts'],
    [false, '/notifications', '/notifications'],
    [false, '/notifications/preferences', '/notifications/preferences'],
])('Ora %s: %s opens %s', async (ora, from, to) => {
    mockOra = ora;
    await open(from);
    await settle();
    expect(screen).toHavePathname(to);
});

test('a link opens over the inbox and goes back to it', async () => {
    mockOra = true;
    await open('/inbox');
    await settle();
    await act(async () => router.push('/notifications', { withAnchor: true }));
    expect(screen).toHavePathname('/notifications');
    await act(async () => router.back());
    expect(screen).toHavePathname('/inbox');
    await act(async () => router.push('/assistant', { withAnchor: true }));
    expect(screen).toHavePathname('/assistant');
});
