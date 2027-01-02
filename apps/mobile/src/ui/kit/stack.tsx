import type { Stack } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { useMemo, type ComponentProps, type ReactNode } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    Text,
    View,
} from 'react-native';

import { useTheme } from '@/design/theme';

import { MAX_FONT_SCALE, systemType } from './type';

/**
 * Options for a native stack (UINavigationController on iOS, Material top
 * app bar on Android): the system font, the brand tint on back buttons and
 * bar items, opaque bars in the app's background colour and no back title
 * text. Spread them into `<Stack screenOptions>`; a tab's first screen adds
 * `tabTitleOptions`, the others `title` and `headerLargeTitle` (iOS).
 */
export function useStackOptions() {
    const { colors } = useTheme();
    return useMemo(
        () => ({
            headerShown: true,
            headerTintColor: colors.primary,
            headerTitleStyle: { color: colors.text },
            headerLargeTitleStyle: { color: colors.text },
            headerStyle: { backgroundColor: colors.background },
            headerLargeStyle: { backgroundColor: colors.background },
            headerShadowVisible: false,
            headerLargeTitleShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal' as const,
            contentStyle: { backgroundColor: colors.background },
        }),
        [colors],
    );
}

type StackOptions = Exclude<
    NonNullable<ComponentProps<typeof Stack.Screen>['options']>,
    (...args: never[]) => unknown
>;

function TabTitle({ title, mark }: { title: string; mark?: ReactNode }) {
    const { colors } = useTheme();
    const text = (
        <Text
            testID="tab-title"
            role="heading"
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={[
                systemType.title,
                { color: colors.text, fontSize: 30, lineHeight: 36 },
            ]}
        >
            {title}
        </Text>
    );
    return mark ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {mark}
            {text}
        </View>
    ) : (
        text
    );
}

/**
 * Whether a pushed screen's title stands large under the bar. iOS leaves
 * the space of a long one empty instead of drawing it ("Telefon
 * numaraları"), so those stay in the bar.
 */
export function hasLargeTitle(title: string): boolean {
    return Platform.OS === 'ios' && title.length <= 16;
}

/**
 * The title of a tab's first screen (Inbox, Contacts, Search …). UIKit puts
 * a large title under the bar's row of buttons; a screen without a back
 * button has nothing on the left of that row, so the title would stand
 * under an empty strip. Here the large title is in the row itself, next to
 * the buttons. Android's app bar does that already.
 *
 * Screens reached from another one keep `headerLargeTitle`: their row has
 * the back button. `title` stays the screen's name for screen readers.
 * `mark` stands before the title (Ora's live icon).
 */
export function tabTitleOptions(title: string, mark?: ReactNode): StackOptions {
    if (Platform.OS !== 'ios')
        return mark
            ? {
                  title,
                  headerTitle: () => <TabTitle title={title} mark={mark} />,
              }
            : { title };
    return {
        title,
        headerTitle: '',
        headerLargeTitle: false,
        unstable_headerLeftItems: () => [
            {
                type: 'custom',
                element: <TabTitle title={title} mark={mark} />,
                hidesSharedBackground: true,
            },
        ],
    };
}

/**
 * Header search bar options (UISearchController on iOS, the toolbar's
 * search action on Android).
 */
export function searchBarOptions({
    placeholder,
    onChange,
    onCancel,
}: {
    placeholder: string;
    onChange: (text: string) => void;
    onCancel?: () => void;
}) {
    return {
        placeholder,
        autoCapitalize: 'none' as const,
        hideWhenScrolling: false,
        onChangeText: (e: { nativeEvent: { text: string } }) =>
            onChange(e.nativeEvent.text),
        onCancelButtonPress: () => {
            onChange('');
            onCancel?.();
        },
    };
}

/**
 * An icon button for a native header (`headerRight`, `headerLeft`). On iOS
 * 26 the system draws the Liquid Glass capsule around it.
 */
export function HeaderButton({
    icon: Icon,
    label,
    onPress,
    testID,
    color,
    badge,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    testID?: string;
    /** The icon's colour (a status dot); the primary colour otherwise. */
    color?: string;
    /** A short count on the icon; `label` says it in words. */
    badge?: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            hitSlop={8}
            onPress={onPress}
            style={{
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            <Icon color={color ?? colors.primary} size={22} />
            {badge ? (
                <Text
                    testID={testID ? `${testID}-badge` : undefined}
                    allowFontScaling={false}
                    style={{
                        position: 'absolute',
                        top: 0,
                        right: 0,
                        minWidth: 17,
                        height: 17,
                        borderRadius: 8.5,
                        overflow: 'hidden',
                        paddingHorizontal: 4,
                        textAlign: 'center',
                        fontSize: 11,
                        lineHeight: 17,
                        fontWeight: '600',
                        color: colors.onPrimary,
                        backgroundColor: colors.primary,
                    }}
                >
                    {badge}
                </Text>
            ) : null}
        </Pressable>
    );
}

/**
 * A text button for a native header: Save, Done, Cancel, Send. `prominent`
 * makes it bold (the confirming action); `loading` shows a spinner in its
 * place; `disabled` greys it out (an invalid form).
 */
export function HeaderTextButton({
    label,
    onPress,
    prominent,
    disabled,
    loading,
    destructive,
    testID,
}: {
    label: string;
    onPress: () => void;
    prominent?: boolean;
    disabled?: boolean;
    loading?: boolean;
    destructive?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    if (loading)
        return (
            <ActivityIndicator
                testID={testID ? `${testID}-loading` : undefined}
                color={colors.primary}
                accessibilityLabel={label}
                style={{ minWidth: 36, minHeight: 36 }}
            />
        );
    const color = disabled
        ? colors.textMuted
        : destructive
          ? colors.danger
          : colors.primary;
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: Boolean(disabled) }}
            disabled={disabled}
            hitSlop={8}
            onPress={onPress}
            style={{
                minHeight: 36,
                paddingHorizontal: 6,
                justifyContent: 'center',
            }}
        >
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    prominent ? systemType.bodyStrong : systemType.body,
                    { color },
                ]}
            >
                {label}
            </Text>
        </Pressable>
    );
}
