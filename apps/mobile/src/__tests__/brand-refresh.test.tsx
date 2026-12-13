import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { type ReactElement } from 'react';
import { Platform, Pressable, Text } from 'react-native';

import { ThemeProvider } from '@/design/theme';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { RefreshMark, useBrandRefresh } from '@/ui/kit/brand-refresh';

type ControlProps = {
    refreshing: boolean;
    onRefresh?: () => void;
    tintColor?: string;
};

// Shows what the hook hands the native refresh control.
function Probe(props: { refreshing: boolean; onRefresh: () => void }) {
    const control = useBrandRefresh(props)
        .refreshControl as ReactElement<ControlProps>;
    return (
        <Pressable testID="pull" onPress={control.props.onRefresh}>
            <Text testID="state">{String(control.props.refreshing)}</Text>
            <Text testID="tint">{control.props.tintColor}</Text>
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

async function mark(pull: number, refreshing = false) {
    await render(
        <PreferencesProvider initial={defaultPreferences}>
            <ThemeProvider>
                <RefreshMark pull={pull} refreshing={refreshing} />
            </ThemeProvider>
        </PreferencesProvider>,
    );
    return JSON.stringify(screen.toJSON());
}

it('draws the mark with the pull and keeps it whole while refreshing', async () => {
    const rest = await mark(0);
    expect(rest).toContain('"opacity":0');
    expect(rest).toContain('"width":0');
    const half = await mark(34);
    expect(half).toMatch(/"width":1[4-6]\./);
    expect(half).not.toContain('"r":');
    const full = await mark(80);
    expect(full).toContain('"width":29.8');
    expect(full).toMatch(/"r":4\b/);
    const refreshing = await mark(0, true);
    expect(refreshing).toContain('"width":29.8');
    expect(refreshing).toContain('"opacity":1');
});

it('shows the native spinner in the brand colour on iOS (1.0.1)', async () => {
    await render(tree(false, jest.fn()));
    expect(screen.getByTestId('tint')).not.toHaveTextContent('transparent');
    expect(screen.getByTestId('tint').props.children).toMatch(/^#/);
});
