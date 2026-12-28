import { useI18n } from '@/i18n/i18n';
import { beforeUppercase } from '@/i18n/text';
import type { ReactNode } from 'react';
import {
    Platform,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';

import { BackdropProvider, useBackdrop } from './page';
import { rowsOf } from './sections';
import { MAX_FONT_SCALE, systemType } from './type';

/**
 * A grouped box for custom React Native content (charts, previews, the
 * automation canvas) that sits next to native `Form`s: the inset grouped
 * look on iOS (rounded, a small caps header and a footnote), a Material 3
 * outlined card on Android. Use it inside `ScrollBody`. Without content it
 * draws nothing, its title included (`rowsOf`).
 */
export function GroupBox({
    title,
    verbatim = false,
    footer,
    right,
    children,
    padded = true,
    style,
    testID,
}: {
    title?: string;
    /** The title is a name (a template's): not in capitals. */
    verbatim?: boolean;
    footer?: string;
    /** A node at the end of the header (a menu, a link). */
    right?: ReactNode;
    children: ReactNode;
    padded?: boolean;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const { locale } = useI18n();
    const ios = Platform.OS === 'ios';
    const plain = useBackdrop() === 'plain';
    if (!rowsOf(children).length) return null;
    return (
        <View testID={testID} style={[{ gap: 6 }, style]}>
            {title || right ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: ios ? spacing.lg : spacing.xs,
                        minHeight: 22,
                    }}
                >
                    {title ? (
                        <Text
                            role="heading"
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                ios ? systemType.footnote : systemType.subhead,
                                {
                                    flex: 1,
                                    color: ios
                                        ? colors.textMuted
                                        : colors.primary,
                                    fontWeight: ios ? '400' : '500',
                                    textTransform:
                                        ios && !verbatim ? 'uppercase' : 'none',
                                },
                            ]}
                        >
                            {ios && !verbatim
                                ? beforeUppercase(title, locale)
                                : title}
                        </Text>
                    ) : (
                        <View style={{ flex: 1 }} />
                    )}
                    {right}
                </View>
            ) : null}
            <View
                style={{
                    backgroundColor: colors.surface,
                    borderRadius: ios ? 12 : 16,
                    // White on the plain page needs an outline on iOS too.
                    borderWidth: !ios
                        ? 1
                        : plain
                          ? StyleSheet.hairlineWidth
                          : 0,
                    borderColor: colors.border,
                    padding: padded ? spacing.lg : 0,
                    overflow: 'hidden',
                }}
            >
                <BackdropProvider value="box">{children}</BackdropProvider>
            </View>
            {footer ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        {
                            color: colors.textMuted,
                            paddingHorizontal: ios ? spacing.lg : spacing.xs,
                        },
                    ]}
                >
                    {footer}
                </Text>
            ) : null}
        </View>
    );
}
