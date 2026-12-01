import type { LucideIcon } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable } from 'react-native';

import { useTheme } from '@/design/theme';

/**
 * Options for a native stack (UINavigationController on iOS, Material top
 * app bar on Android): the system font, the brand tint on back buttons and
 * bar items, opaque bars in the app's background colour and no back title
 * text. Spread them into `<Stack screenOptions>`; screens add `title`,
 * `headerLargeTitle` (iOS) and `headerSearchBarOptions` themselves.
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
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    testID?: string;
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
            <Icon color={colors.primary} size={22} />
        </Pressable>
    );
}
