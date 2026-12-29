import {
    fireEvent,
    render,
    renderHook,
    screen,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';

import { ThemeProvider } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import {
    Form,
    FormSection,
    FormTextField,
    closeKeyboard,
    useLeaveForm,
} from '@/ui/kit';

type Input = {
    testID?: string;
    style?: { width?: unknown };
    modifiers?: Record<string, unknown>[];
};
const mockInputs: Input[] = [];
jest.mock('@expo/ui', () => {
    const actual = jest.requireActual('@expo/ui');
    const { TextInput } = jest.requireActual('react-native');
    return {
        ...actual,
        TextInput: (p: Input & { onFocus?: () => void }) => {
            mockInputs.push(p);
            return <TextInput testID={p.testID} onFocus={p.onFocus} />;
        },
    };
});

const dismiss = KeyboardController.dismiss as jest.Mock;
const os = Platform.OS;
beforeEach(() => {
    dismiss.mockClear();
    mockInputs.length = 0;
});
afterEach(() => {
    Platform.OS = os;
});

const tree = (children: ReactNode) => (
    <PreferencesProvider initial={{ ...defaultPreferences, locale: 'en' }}>
        <I18nProvider>
            <ThemeProvider>
                <Form>
                    <FormSection>{children}</FormSection>
                </Form>
            </ThemeProvider>
        </I18nProvider>
    </PreferencesProvider>
);
const title = (
    <FormTextField
        key="a"
        testID="title"
        label="Title"
        onChangeText={jest.fn()}
    />
);
const link = (
    <FormTextField
        key="b"
        testID="link"
        label="Link"
        onChangeText={jest.fn()}
    />
);

it('leaves only after the keyboard is gone, and once', async () => {
    let gone = () => {};
    dismiss.mockReturnValueOnce(
        new Promise<void>((resolve) => {
            gone = resolve;
        }),
    );
    const { result } = await renderHook(() => useLeaveForm());
    const go = jest.fn();
    const first = result.current(go);
    const second = result.current(go);
    await second;
    expect(go).not.toHaveBeenCalled();
    gone();
    await first;
    expect(go).toHaveBeenCalledTimes(1);
});

it('leaves even when the keyboard never says it is gone', async () => {
    dismiss.mockReturnValueOnce(new Promise<void>(() => {}));
    const { result } = await renderHook(() => useLeaveForm());
    const go = jest.fn();
    await result.current(go);
    expect(go).toHaveBeenCalledTimes(1);
});

it('does not wait on Android', async () => {
    Platform.OS = 'android';
    await closeKeyboard();
    expect(dismiss).not.toHaveBeenCalled();
});

it('closes the keyboard when the row of the active field goes', async () => {
    const { rerender } = await render(tree([title, link]));
    await fireEvent(screen.getByTestId('title'), 'focus');
    await rerender(tree([title]));
    expect(dismiss).not.toHaveBeenCalled();
    await rerender(tree([link]));
    expect(dismiss).toHaveBeenCalledTimes(1);
});

it('makes a field as wide as its row on iOS, without a percentage', async () => {
    await render(tree(title));
    const field = mockInputs.at(-1)!;
    expect(field.style?.width).toBeUndefined();
    expect(field.modifiers?.[0]).toMatchObject({
        $type: 'frame',
        maxWidth: Infinity,
    });
});
