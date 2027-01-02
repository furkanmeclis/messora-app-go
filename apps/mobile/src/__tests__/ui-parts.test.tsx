import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from '@/design/theme';
import { palettes } from '@/design/tokens';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
    type Preferences,
} from '@/preferences/preferences';
import {
    ErrorNotice,
    FieldFrame,
    NativeSheet,
    SheetRow,
    SheetSection,
    TextField,
    tabTitleOptions,
    useFormErrors,
} from '@/ui/kit';
import { rowsOf } from '@/ui/kit/sections';
import { MarkdownEditor } from '@/ui/markdown';

// A presented native sheet renders its content in place (its real host
// window takes touches; the test renderer would see `pointerEvents: none`).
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
            containerColor,
        }: {
            isPresented: boolean;
            children: ReactNode;
            testID?: string;
            containerColor?: string;
        }) =>
            isPresented ? (
                <View
                    testID={testID}
                    style={{ backgroundColor: containerColor }}
                >
                    {children}
                </View>
            ) : null,
    };
});

const show = (children: ReactNode, prefs: Partial<Preferences> = {}) =>
    render(
        <SafeAreaProvider
            initialMetrics={{
                frame: { x: 0, y: 0, width: 390, height: 844 },
                insets: { top: 47, left: 0, right: 0, bottom: 34 },
            }}
        >
            <PreferencesProvider
                initial={{
                    ...defaultPreferences,
                    locale: 'en',
                    theme: 'light',
                    ...prefs,
                }}
            >
                <ThemeProvider>
                    <I18nProvider>{children}</I18nProvider>
                </ThemeProvider>
            </PreferencesProvider>
        </SafeAreaProvider>,
    );

const styleOf = (el: { props: { style?: unknown } }) =>
    StyleSheet.flatten(el.props.style as object) as Record<string, unknown>;

describe('NativeSheet', () => {
    it.each(['light', 'dark'] as const)(
        'draws on the %s theme, whatever the phone is set to',
        async (theme) => {
            const colors = palettes[theme];
            await show(
                <NativeSheet visible onClose={jest.fn()} title="Tag" testID="s">
                    <SheetSection title="All tags">
                        <SheetRow testID="row" title="VIP" />
                    </SheetSection>
                </NativeSheet>,
                { theme },
            );
            expect(styleOf(screen.getByTestId('s')).backgroundColor).toBe(
                colors.sheet,
            );
            for (const text of ['Tag', 'VIP'])
                expect(styleOf(screen.getByText(text)).color).toBe(colors.text);
        },
    );

    it('has the title and close above, and the confirming button at its foot', async () => {
        const close = jest.fn();
        const save = jest.fn();
        await show(
            <NativeSheet
                visible
                onClose={close}
                title="Edit tag"
                action={{ label: 'Save', onPress: save, testID: 'save' }}
                error="It could not be saved."
            />,
        );
        expect(screen.getByRole('heading', { name: 'Edit tag' })).toBeTruthy();
        await fireEvent.press(screen.getByTestId('save'));
        expect(save).toHaveBeenCalledTimes(1);
        await fireEvent.press(screen.getByTestId('sheet-close'));
        expect(close).toHaveBeenCalledTimes(1);
        // A failed request is said in the sheet, not in a toast under it.
        expect(screen.getByText('It could not be saved.')).toBeTruthy();
    });

    it('goes back from a second page, and can still be closed', async () => {
        const back = jest.fn();
        await show(
            <NativeSheet
                visible
                onClose={jest.fn()}
                onBack={back}
                title="Hand over"
            />,
        );
        expect(screen.getByTestId('sheet-close')).toBeTruthy();
        await fireEvent.press(screen.getByTestId('sheet-back'));
        expect(back).toHaveBeenCalled();
    });

    it('does not run its action while it is loading', async () => {
        const save = jest.fn();
        await show(
            <NativeSheet
                visible
                onClose={jest.fn()}
                title="Edit"
                action={{
                    label: 'Save',
                    onPress: save,
                    loading: true,
                    testID: 'save',
                }}
            />,
        );
        await fireEvent.press(screen.getByTestId('save'));
        expect(save).not.toHaveBeenCalled();
    });
});

describe('sections without content', () => {
    it('counts rows through fragments and drops empty slots', () => {
        expect(rowsOf([null, false, undefined, ''])).toHaveLength(0);
        expect(
            rowsOf(
                <>
                    {null}
                    <>
                        <Text>a</Text>
                        {false}
                    </>
                    <Text>b</Text>
                </>,
            ),
        ).toHaveLength(2);
    });

    it('show no title and no footer', async () => {
        await show(
            <>
                <SheetSection title="Notes" footer="Only the team sees them.">
                    {null}
                </SheetSection>
                <SheetSection title="Tags">
                    <SheetRow title="VIP" />
                </SheetSection>
            </>,
        );
        expect(screen.queryByText('Notes')).toBeNull();
        expect(screen.queryByText('Only the team sees them.')).toBeNull();
        expect(screen.getByText('Tags')).toBeTruthy();
    });
});

describe('TextField', () => {
    it('keeps the label visible and does not repeat it as placeholder', async () => {
        await show(
            <>
                <TextField testID="a" label="Name" placeholder="Name" />
                <TextField testID="b" label="Tel" placeholder="+90" optional />
            </>,
        );
        expect(screen.getByText('Name')).toBeTruthy();
        expect(screen.getByTestId('a').props.placeholder).toBeUndefined();
        expect(screen.getByTestId('b').props.placeholder).toBe('+90');
        expect(screen.getByText('Optional')).toBeTruthy();
    });

    it('says what is wrong under the field and to screen readers', async () => {
        await show(
            <TextField
                testID="a"
                label="Name"
                hint="As on your invoice."
                error="Enter a name."
            />,
        );
        expect(screen.getByTestId('a-error')).toHaveTextContent(
            'Enter a name.',
        );
        expect(styleOf(screen.getByTestId('a-error')).color).toBe(
            palettes.light.danger,
        );
        expect(screen.getByRole('alert')).toBeTruthy();
        expect(screen.queryByText('As on your invoice.')).toBeNull();
    });
});

function Example({ onSave }: { onSave: () => void }) {
    const [name, setName] = useState('');
    const errors = useFormErrors<'kind' | 'name'>();
    return (
        <>
            <FieldFrame
                label="Kind"
                errorTestID="kind-error"
                {...errors.field('kind')}
            >
                <Text>…</Text>
            </FieldFrame>
            <TextField
                testID="name"
                label="Name"
                value={name}
                onChangeText={setName}
                {...errors.field('name')}
            />
            <Text
                testID="save"
                onPress={() => {
                    if (
                        errors.check({
                            kind: false,
                            name: !name && 'Enter a name.',
                        })
                    )
                        onSave();
                }}
            >
                Save
            </Text>
        </>
    );
}

describe('useFormErrors', () => {
    it('marks what is wrong, lets go on editing and then passes', async () => {
        const save = jest.fn();
        await show(<Example onSave={save} />);
        expect(screen.queryByTestId('name-error')).toBeNull();
        await fireEvent.press(screen.getByTestId('save'));
        expect(screen.getByTestId('name-error')).toBeTruthy();
        expect(screen.queryByTestId('kind-error')).toBeNull();
        expect(save).not.toHaveBeenCalled();
        await fireEvent.changeText(screen.getByTestId('name'), 'Elif');
        expect(screen.queryByTestId('name-error')).toBeNull();
        await fireEvent.press(screen.getByTestId('save'));
        expect(save).toHaveBeenCalledTimes(1);
    });
});

test('an error notice cannot be taken for a hint and leads to the problem', async () => {
    const fix = jest.fn();
    await show(<ErrorNotice testID="e" title="Name it." onFix={fix} />);
    expect(styleOf(screen.getByText('Name it.')).color).toBe(
        palettes.light.onDangerSoft,
    );
    await fireEvent.press(screen.getByTestId('e-action'));
    expect(fix).toHaveBeenCalled();
});

test('the Markdown editor formats, previews and keeps the text', async () => {
    function Editor() {
        const [text, setText] = useState('**Be** brief');
        return (
            <MarkdownEditor
                testID="md"
                label="Instructions"
                value={text}
                onChange={setText}
            />
        );
    }
    await show(<Editor />);
    await fireEvent.press(screen.getByTestId('md-preview'));
    expect(screen.getByTestId('md-preview-body')).toHaveTextContent('Be brief');
    await fireEvent.press(screen.getByTestId('md-preview'));
    await fireEvent(screen.getByTestId('md'), 'selectionChange', {
        nativeEvent: { selection: { start: 7, end: 12 } },
    });
    await fireEvent.press(screen.getByTestId('md-italic'));
    expect(screen.getByTestId('md').props.value).toBe('**Be** _brief_');
});

test("a tab's first screen has its title in the row of the buttons", () => {
    expect(tabTitleOptions('Inbox')).toMatchObject({
        title: 'Inbox',
        headerTitle: '',
        headerLargeTitle: false,
    });
});
