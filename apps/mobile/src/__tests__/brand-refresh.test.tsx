import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { type ReactElement } from 'react';
import { Platform, Pressable, Text } from 'react-native';

import { ThemeProvider } from '@/design/theme';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { useBrandRefresh } from '@/ui/kit/brand-refresh';

type ControlProps = { refreshing: boolean; onRefresh?: () => void };

// Shows what the hook hands the native refresh control.
function Probe(props: { refreshing: boolean; onRefresh: () => void }) {
    const control = useBrandRefresh(props)
        .refreshControl as ReactElement<ControlProps>;
    return (
        <Pressable testID="pull" onPress={control.props.onRefresh}>
            <Text testID="state">{String(control.props.refreshing)}</Text>
        </Pressable>
    );
}

function tree(refreshing: boolean, onRefresh: () => void) {
    return (
        <PreferencesProvider initial={defaultPreferences}>
            <ThemeProvider>
                <Probe refreshing={refreshing} onRefresh={onRefresh} />
            </ThemeProvider>
        </PreferencesProvider>
    );
}

beforeEach(() => {
    Platform.OS = 'ios';
});

it('ignores a background refetch: the list is not held down', async () => {
    const onRefresh = jest.fn();
    await render(tree(false, onRefresh));
    await act(async () => screen.rerender(tree(true, onRefresh)));
    expect(screen.getByTestId('state')).toHaveTextContent('false');
});

it('shows a pulled refresh until its refetch ends', async () => {
    const onRefresh = jest.fn();
    await render(tree(false, onRefresh));
    await act(async () => fireEvent.press(screen.getByTestId('pull')));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('state')).toHaveTextContent('true');
    await act(async () => screen.rerender(tree(true, onRefresh)));
    expect(screen.getByTestId('state')).toHaveTextContent('true');
    await act(async () => screen.rerender(tree(false, onRefresh)));
    expect(screen.getByTestId('state')).toHaveTextContent('false');
});
