import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import TabsLayout from '@/app/(app)/(tabs)/_layout';
import { ThemeProvider } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';

let mockOra = true;
jest.mock('@/navigation/use-modules', () => ({ useOraTab: () => mockOra }));
jest.mock('@/navigation/ipad-sidebar', () => ({
    IPAD_SIDEBAR: true,
    useSidebarPaint: () => undefined,
}));
jest.mock('@/navigation/tab-bar', () => ({ useTabBarHidden: () => false }));
jest.mock('@/features/inbox/api', () => ({
    useUnreadConversationCount: () => 2,
}));
jest.mock('@/features/notifications/api', () => ({
    useUnreadNotificationCount: () => 7,
}));
let mockQuestions = 0;
jest.mock('@/features/team-questions/api', () => ({
    useQuestionCount: () => mockQuestions,
}));
jest.mock('@/features/colleague-questions/api', () => ({
    useColleagueCount: () => 0,
}));
// The guard as expo-router reads it: a tab behind a closed one is not in the
// bar, and its address leads to `redirectTo`.
jest.mock('expo-router', () => {
    const { Text } = jest.requireActual('react-native');
    return {
        Stack: {
            Protected: ({
                guard,
                redirectTo,
                children,
            }: {
                guard: boolean;
                redirectTo: string;
                children: ReactNode;
            }) =>
                guard ? children : <Text testID="redirect">{redirectTo}</Text>,
        },
    };
});
jest.mock('expo-router/native-tabs', () => {
    const { Text, View } = jest.requireActual('react-native');
    const Tabs = ({ children }: { children: ReactNode }) => (
        <View>{children}</View>
    );
    const Trigger = ({
        name,
        children,
    }: {
        name: string;
        children: ReactNode;
    }) => <View testID={`tab-${name}`}>{children}</View>;
    function Label({ children }: { children: ReactNode }) {
        return <Text>{children}</Text>;
    }
    function Icon(props: object) {
        return <View testID="icon" {...props} />;
    }
    function Badge({
        hidden,
        children,
    }: {
        hidden?: boolean;
        children: ReactNode;
    }) {
        return hidden ? null : <Text testID="badge">{children}</Text>;
    }
    Object.assign(Trigger, { Label, Icon, Badge });
    Object.assign(Tabs, { Trigger });
    return { NativeTabs: Tabs };
});

const show = () =>
    render(
        <PreferencesProvider initial={{ ...defaultPreferences, locale: 'tr' }}>
            <ThemeProvider>
                <I18nProvider>
                    <TabsLayout />
                </I18nProvider>
            </ThemeProvider>
        </PreferencesProvider>,
    );
const tabs = () =>
    screen.getAllByTestId(/^tab-/).map((x) => x.props.testID as string);

test('Ora has the third place, in one colour and without a badge of its own', async () => {
    mockOra = true;
    await show();
    expect(tabs()).toEqual([
        'tab-inbox',
        'tab-contacts',
        'tab-assistant',
        'tab-search',
        'tab-(more)',
    ]);
    expect(screen.getByText('Ora')).toBeTruthy();
    // Only the inbox counts while the AI asks the team nothing.
    expect(screen.getAllByTestId('badge')).toHaveLength(1);
    expect(screen.getByTestId('redirect')).toHaveTextContent('/notifications');
});

test('Ora counts the questions to the team', async () => {
    mockOra = true;
    mockQuestions = 3;
    await show();
    expect(screen.getAllByTestId('badge')).toHaveLength(2);
    expect(screen.getByText('3')).toBeTruthy();
    mockQuestions = 0;
});

test('without Ora the notifications stay where they were', async () => {
    mockOra = false;
    await show();
    expect(tabs()).toEqual([
        'tab-inbox',
        'tab-contacts',
        'tab-alerts',
        'tab-search',
        'tab-(more)',
    ]);
    expect(screen.getByText('Bildirimler')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByTestId('redirect')).toHaveTextContent('/ora');
});
