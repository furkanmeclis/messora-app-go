import { fireEvent, render, screen } from '@testing-library/react-native';
import { Inbox, Trash2 } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AA, contrast, HUES, softColors } from '@/design/color';
import { ThemeProvider } from '@/design/theme';
import { palettes, touchSlop, type ColorScheme } from '@/design/tokens';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import {
    Avatar,
    BUTTON_HEIGHT,
    ConfirmProvider,
    FilterChip,
    IconBox,
    NativeSheet,
    Pill,
    SheetActions,
    SheetButton,
    useConfirm,
} from '@/ui/kit';

jest.mock('@expo/ui', () => {
    const actual = jest.requireActual('@expo/ui');
    const { View } = jest.requireActual('react-native');
    return {
        ...actual,
        RNHostView: ({ children }: { children: ReactNode }) => (
            <View>{children}</View>
        ),
        BottomSheet: ({
            isPresented,
            children,
            testID,
        }: {
            isPresented: boolean;
            children: ReactNode;
            testID?: string;
        }) => (isPresented ? <View testID={testID}>{children}</View> : null),
    };
});

const show = (children: ReactNode, theme: ColorScheme = 'light') =>
    render(
        <SafeAreaProvider
            initialMetrics={{
                frame: { x: 0, y: 0, width: 390, height: 844 },
                insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}
        >
            <PreferencesProvider
                initial={{ ...defaultPreferences, locale: 'en', theme }}
            >
                <ThemeProvider>
                    <I18nProvider>{children}</I18nProvider>
                </ThemeProvider>
            </PreferencesProvider>
        </SafeAreaProvider>,
    );

const styleOf = (el: { props: { style?: unknown } }) =>
    StyleSheet.flatten(el.props.style as object) as Record<string, unknown>;

describe('SheetButton', () => {
    it.each(['ios', 'android'])('keeps the whole touch area on %s', (os) => {
        const target = os === 'android' ? 48 : 44;
        for (const height of Object.values(BUTTON_HEIGHT)) {
            const slop = touchSlop(height, os);
            expect(height + slop.top + slop.bottom).toBeGreaterThanOrEqual(
                target,
            );
        }
    });

    it('is 44 for the main action, 40 for others and 38 in narrow places', async () => {
        await show(
            <>
                <SheetButton testID="main" label="Save" onPress={jest.fn()} />
                <SheetButton
                    testID="plain"
                    plain
                    label="Later"
                    onPress={jest.fn()}
                />
                <SheetButton
                    testID="file"
                    plain
                    size="compact"
                    label="Open"
                    onPress={jest.fn()}
                />
            </>,
        );
        const height = (id: string) =>
            styleOf(screen.getByTestId(id)).minHeight;
        expect([height('main'), height('plain'), height('file')]).toEqual([
            44, 40, 38,
        ]);
        expect(screen.getByTestId('file').props.hitSlop.top).toBeGreaterThan(0);
    });

    it('shares the line in a pair, and wraps instead of cutting a label', async () => {
        await show(
            <SheetActions testID="pair">
                <SheetButton testID="a" plain label="No" onPress={jest.fn()} />
                <SheetButton testID="b" label="Yes" onPress={jest.fn()} />
            </SheetActions>,
        );
        expect(styleOf(screen.getByTestId('pair')).flexWrap).toBe('wrap');
        expect(styleOf(screen.getByTestId('a')).flexGrow).toBe(1);
        expect(screen.getByText('Yes').props.numberOfLines).toBeUndefined();
    });
});

describe('soft colours', () => {
    it.each(['light', 'dark'] as const)('are readable on %s', (scheme) => {
        for (const color of [...Object.values(HUES), '#FACC15', '#111111']) {
            const { bg, fg } = softColors(color, scheme);
            expect(contrast(fg, bg)).toBeGreaterThanOrEqual(AA);
        }
    });

    it('give a person the same colour everywhere', async () => {
        await show(
            <>
                <Avatar name="Ece Deneme" size={38} />
                <Avatar name="Ece Deneme" size={24} />
            </>,
        );
        const [a, b] = screen.getAllByLabelText('Ece Deneme');
        expect(styleOf(a!).backgroundColor).toBe(styleOf(b!).backgroundColor);
    });
});

test('a filter says its name and its number', async () => {
    await show(
        <>
            <FilterChip
                label="All"
                icon={Inbox}
                count={24}
                onPress={jest.fn()}
            />
            <FilterChip label="Mine" onPress={jest.fn()} />
        </>,
    );
    expect(screen.getByRole('button', { name: 'All, 24' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mine' })).toBeTruthy();
});

test('a status is words on a soft fill; a box alone has a name', async () => {
    await show(
        <>
            <Pill testID="p" label="Waiting" tone="warning" />
            <IconBox icon={Trash2} tone="danger" label="Deleted" />
        </>,
    );
    expect(styleOf(screen.getByTestId('p')).backgroundColor).toBe(
        palettes.light.warningSoft,
    );
    expect(screen.getByLabelText('Deleted')).toBeTruthy();
});

describe('useConfirm', () => {
    function Ask({ onAnswer }: { onAnswer: (ok: boolean) => void }) {
        const confirm = useConfirm();
        return (
            <Text
                testID="ask"
                onPress={() => {
                    void confirm({
                        title: 'Delete this label?',
                        name: 'Winter',
                        confirmLabel: 'Delete',
                        deletes: true,
                    }).then(onAnswer);
                }}
            >
                ask
            </Text>
        );
    }

    it('asks in a sheet with the name of what goes', async () => {
        const answer = jest.fn();
        await show(
            <ConfirmProvider>
                <Ask onAnswer={answer} />
            </ConfirmProvider>,
        );
        await fireEvent.press(screen.getByTestId('ask'));
        expect(screen.getByText('Winter')).toBeTruthy();
        await fireEvent.press(screen.getByTestId('confirm-ok'));
        expect(answer).toHaveBeenLastCalledWith(true);
        await fireEvent.press(screen.getByTestId('ask'));
        await fireEvent.press(screen.getByTestId('sheet-close'));
        expect(answer).toHaveBeenLastCalledWith(false);
    });

    it('uses the system dialog over an open sheet', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        await show(
            <ConfirmProvider>
                <NativeSheet visible onClose={jest.fn()} title="Label">
                    <Ask onAnswer={jest.fn()} />
                </NativeSheet>
            </ConfirmProvider>,
        );
        await fireEvent.press(screen.getByTestId('ask'));
        expect(alert).toHaveBeenCalledWith(
            'Delete this label?',
            'Winter',
            expect.any(Array),
            expect.any(Object),
        );
        alert.mockRestore();
    });
});
