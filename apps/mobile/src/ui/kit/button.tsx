import type { LucideIcon } from 'lucide-react-native';
import { createContext, useContext, type ReactNode } from 'react';
import {
    ActivityIndicator,
    Pressable,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';
import { touchSlop } from '@/design/tokens';

import { MAX_FONT_SCALE, systemType } from './type';

/** Drawn heights. The touch area is never smaller than the platform's. */
export const BUTTON_HEIGHT = { main: 44, card: 40, compact: 38 } as const;

export type ButtonSize = keyof typeof BUTTON_HEIGHT;

/** Inside `SheetActions` the buttons share the line. */
const InActions = createContext(false);

/**
 * The app's button, in React Native: filled in the brand colour for the main
 * action, outlined (`plain`) for every other one, red when `destructive`.
 * Give it an `icon`. `loading` shows a spinner.
 *
 * - Heights: 44 for the main action, 40 when `plain` or with `size="card"`,
 *   38 with `size="compact"` (a file card and other narrow places).
 * - It fills the width it is given. A single secondary action ("Withdraw")
 *   does not: `fit` makes it as wide as its text.
 * - Two or more side by side belong in `SheetActions`.
 */
export function SheetButton({
    label,
    icon: Icon,
    leading,
    onPress,
    plain,
    destructive,
    size = plain ? 'card' : 'main',
    fit,
    disabled,
    loading,
    accessibilityLabel,
    accessibilityHint,
    testID,
    style,
}: {
    label: string;
    icon?: LucideIcon;
    /** In place of `icon`: Ora's mark, an avatar. */
    leading?: ReactNode;
    onPress: () => void;
    plain?: boolean;
    destructive?: boolean;
    size?: ButtonSize;
    /** As wide as its text, at the start of the line. */
    fit?: boolean;
    disabled?: boolean;
    loading?: boolean;
    /** When the label alone does not say what it acts on. */
    accessibilityLabel?: string;
    accessibilityHint?: string;
    testID?: string;
    style?: StyleProp<ViewStyle>;
}) {
    const { colors } = useTheme();
    const inActions = useContext(InActions);
    const height = BUTTON_HEIGHT[size];
    const fill = destructive ? colors.danger : colors.primary;
    const text = plain
        ? destructive
            ? colors.danger
            : colors.text
        : destructive
          ? colors.onDanger
          : colors.onPrimary;
    const glyph = plain && !destructive ? colors.primary : text;
    const off = Boolean(disabled || loading);
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityHint={accessibilityHint}
            accessibilityState={{ disabled: off, busy: loading }}
            disabled={off}
            hitSlop={touchSlop(height)}
            onPress={onPress}
            style={({ pressed }) => [
                {
                    flexDirection: 'row',
                    gap: 8,
                    // Grows with large text and with a label on two lines.
                    minHeight: height,
                    paddingVertical: 6,
                    paddingHorizontal: 12,
                    borderRadius: 13,
                    borderWidth: 1,
                    borderColor: plain ? colors.border : fill,
                    backgroundColor: plain ? colors.sheetCard : fill,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
                },
                inActions
                    ? { flexGrow: 1, flexShrink: 1, maxWidth: '100%' }
                    : fit
                      ? { alignSelf: 'flex-start', maxWidth: '100%' }
                      : null,
                style,
            ]}
        >
            {loading ? (
                <ActivityIndicator color={glyph} />
            ) : (
                <>
                    {leading ??
                        (Icon ? <Icon color={glyph} size={17} /> : null)}
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            {
                                color: text,
                                fontWeight: '600',
                                textAlign: 'center',
                                flexShrink: 1,
                            },
                        ]}
                    >
                        {label}
                    </Text>
                </>
            )}
        </Pressable>
    );
}

/**
 * Buttons side by side: first what gives up (`plain`), last the main action.
 * When the labels do not fit beside each other (long words, large text) they
 * go below each other, so nothing is cut.
 */
export function SheetActions({
    children,
    style,
    testID,
}: {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    return (
        <InActions.Provider value>
            <View
                testID={testID}
                style={[
                    {
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        alignItems: 'stretch',
                        gap: 8,
                    },
                    style,
                ]}
            >
                {children}
            </View>
        </InActions.Provider>
    );
}
