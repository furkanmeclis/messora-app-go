import { BottomSheet, RNHostView } from '@expo/ui';
import { imePadding } from '@expo/ui/jetpack-compose/modifiers';
import { ChevronLeft, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
    ActivityIndicator,
    Platform,
    Pressable,
    ScrollView,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import { ErrorNotice } from './notice';
import { useCountSheet } from './open-sheets';
import { RevealProvider, useRevealRoot } from './reveal';
import { systemType } from './type';

export type SheetSize = 'auto' | 'half' | 'full';

/** The confirming button of a sheet's header (Save, Apply, Done). */
export type SheetAction = {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    loading?: boolean;
    testID?: string;
};

/** The grabber, the header, the status bar and a strip of the page behind. */
const CHROME = 150;

/**
 * The app's one bottom sheet: SwiftUI's sheet on iOS and Material 3's modal
 * bottom sheet on Android, with React Native content on the theme's own
 * opaque surface (`colors.sheet`), so text is readable in light and dark
 * whatever lies behind it.
 *
 * - The header has the close button, the title and, for forms, the
 *   confirming `action`. `icon` and `subtitle` say what the sheet is about.
 * - The content scrolls by itself, ends above the keyboard and the home
 *   indicator, and has even side padding. For a virtualised list (or any
 *   content with its own scroll view) pass `scroll={false}`.
 * - `footer` stays visible under the content: the main button of a flow.
 * - `error` is for a failed request. A toast is drawn under an open sheet
 *   and cannot be seen, so report problems here, never with a toast.
 * - `size`: `auto` fits the content (and scrolls when it is taller than the
 *   screen), `half` opens at half height and can be dragged up, `full`
 *   opens tall (long forms, lists).
 *
 * Inside, use `TextField`, `SheetSection` with `SheetRow`/`SheetInfo`,
 * `SheetButton` and `SheetText`; native Expo UI views and gesture-handler
 * gestures do not work in a sheet's own window.
 */
export function NativeSheet({
    visible,
    onClose,
    onBack,
    title,
    subtitle,
    icon: Icon,
    size = 'auto',
    action,
    headerRight,
    footer,
    error,
    scroll = true,
    padded = true,
    children,
    testID,
}: {
    visible: boolean;
    onClose: () => void;
    /** On a second page of the sheet: a back button in place of close. */
    onBack?: () => void;
    title?: string;
    /** A muted line under the title. */
    subtitle?: string;
    /** Drawn in a tinted circle above the title. */
    icon?: LucideIcon;
    size?: SheetSize;
    action?: SheetAction;
    /** A node in place of `action` (rarely needed). */
    headerRight?: ReactNode;
    /** Pinned under the content, above the keyboard. */
    footer?: ReactNode;
    /** A failed request, in the app's language; shown above the footer. */
    error?: string | null;
    /** The sheet scrolls its content (default). */
    scroll?: boolean;
    /** Side padding and the gap between blocks (default on). */
    padded?: boolean;
    children?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const win = useWindowDimensions();
    useCountSheet(visible);
    const insets = useSafeAreaInsets();
    const keyboard = useKeyboardState((s) => (s.isVisible ? s.height : 0));
    const [footerHeight, setFooterHeight] = useState(0);
    const { scrollRef, innerRef, reveal } = useRevealRoot();
    const auto = size === 'auto';
    const android = Platform.OS === 'android';

    const content = padded ? (
        <View
            style={{
                paddingHorizontal: spacing.lg,
                gap: spacing.lg,
                // Without the sheet's scroll view the content fills it.
                flex: scroll || auto ? undefined : 1,
            }}
        >
            {children}
        </View>
    ) : (
        children
    );
    const body = !scroll ? (
        <View style={auto ? undefined : { flex: 1 }}>{content}</View>
    ) : (
        <ScrollView
            ref={scrollRef}
            style={
                auto
                    ? {
                          flexGrow: 0,
                          // A sheet taller than the room it has scrolls
                          // instead of being cut off.
                          maxHeight: Math.max(
                              160,
                              win.height -
                                  insets.top -
                                  insets.bottom -
                                  keyboard -
                                  footerHeight -
                                  CHROME,
                          ),
                      }
                    : { flex: 1 }
            }
            nestedScrollEnabled
            bounces={!auto}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={{
                paddingTop: spacing.xs,
                paddingBottom: spacing.lg,
            }}
        >
            <View ref={innerRef} collapsable={false}>
                <RevealProvider reveal={reveal}>{content}</RevealProvider>
            </View>
        </ScrollView>
    );

    return (
        <BottomSheet
            isPresented={visible}
            onDismiss={onClose}
            testID={testID}
            snapPoints={
                auto ? undefined : size === 'half' ? ['half', 'full'] : ['full']
            }
            contentPadding={0}
            containerColor={colors.sheet}
        >
            {/* The sheet's width always, the content's height for `auto`.
                With both axes from the content, fields shrink to their text
                and the header ends in the middle of the sheet. */}
            <RNHostView
                matchContents={auto ? { vertical: true } : false}
                modifiers={android ? [imePadding()] : undefined}
            >
                <View
                    style={[
                        { backgroundColor: colors.sheet },
                        auto ? null : { flex: 1 },
                    ]}
                >
                    {title || action || headerRight ? (
                        <SheetHeader
                            title={title}
                            subtitle={subtitle}
                            icon={Icon}
                            onClose={onClose}
                            onBack={onBack}
                            action={action}
                            right={headerRight}
                        />
                    ) : (
                        <View style={{ height: android ? 0 : spacing.xl }} />
                    )}
                    {body}
                    {error || footer ? (
                        <View
                            onLayout={(e) =>
                                setFooterHeight(e.nativeEvent.layout.height)
                            }
                            style={{
                                paddingHorizontal: spacing.lg,
                                paddingTop: spacing.sm,
                                paddingBottom: spacing.md,
                                gap: spacing.md,
                                backgroundColor: colors.sheet,
                            }}
                        >
                            {error ? (
                                <ErrorNotice
                                    testID="sheet-error"
                                    title={error}
                                />
                            ) : null}
                            {footer}
                        </View>
                    ) : null}
                </View>
            </RNHostView>
        </BottomSheet>
    );
}

function SheetHeader({
    title,
    subtitle,
    icon: Icon,
    onClose,
    onBack,
    action,
    right,
}: {
    title?: string;
    subtitle?: string;
    icon?: LucideIcon;
    onClose: () => void;
    onBack?: () => void;
    action?: SheetAction;
    right?: ReactNode;
}) {
    const { colors, spacing } = useTheme();
    const t = useT();
    const Glyph = onBack ? ChevronLeft : X;
    return (
        <View
            style={{
                paddingHorizontal: spacing.lg,
                paddingTop: Platform.OS === 'ios' ? spacing.lg : 0,
                paddingBottom: spacing.md,
                gap: spacing.md,
            }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    minHeight: 40,
                }}
            >
                <View style={{ flex: 1, alignItems: 'flex-start' }}>
                    <Pressable
                        testID={onBack ? 'sheet-back' : 'sheet-close'}
                        role="button"
                        accessibilityLabel={
                            onBack ? t('common.back') : t('common.close')
                        }
                        hitSlop={8}
                        onPress={onBack ?? onClose}
                        style={({ pressed }) => ({
                            width: 36,
                            height: 36,
                            borderRadius: 18,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderWidth: 1,
                            borderColor: colors.border,
                            backgroundColor: colors.sheetCard,
                            opacity: pressed ? 0.6 : 1,
                        })}
                    >
                        <Glyph
                            color={colors.text}
                            size={onBack ? 20 : 18}
                            strokeWidth={2.25}
                        />
                    </Pressable>
                </View>
                <Text
                    role="heading"
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.4}
                    style={[
                        systemType.headline,
                        {
                            color: colors.text,
                            textAlign: 'center',
                            flexShrink: 1,
                            maxWidth: '62%',
                        },
                    ]}
                >
                    {title}
                </Text>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    {right ?? (action ? <HeaderAction {...action} /> : null)}
                </View>
            </View>
            {Icon || subtitle ? (
                <View style={{ alignItems: 'center', gap: spacing.sm }}>
                    {Icon ? (
                        <View
                            style={{
                                width: 56,
                                height: 56,
                                borderRadius: 28,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: colors.primarySoft,
                            }}
                        >
                            <Icon color={colors.onPrimarySoft} size={26} />
                        </View>
                    ) : null}
                    {subtitle ? (
                        <Text
                            maxFontSizeMultiplier={1.6}
                            style={[
                                systemType.subhead,
                                {
                                    color: colors.textMuted,
                                    textAlign: 'center',
                                },
                            ]}
                        >
                            {subtitle}
                        </Text>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

function HeaderAction({
    label,
    onPress,
    disabled,
    loading,
    testID,
}: SheetAction) {
    const { colors } = useTheme();
    const off = Boolean(disabled || loading);
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: off, busy: loading }}
            disabled={off}
            hitSlop={6}
            onPress={onPress}
            style={({ pressed }) => ({
                minWidth: 64,
                minHeight: 36,
                borderRadius: 18,
                paddingHorizontal: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: disabled ? colors.sheetCard : colors.primary,
                borderWidth: 1,
                borderColor: disabled ? colors.border : colors.primary,
                opacity: pressed ? 0.8 : 1,
            })}
        >
            {loading ? (
                <ActivityIndicator
                    size="small"
                    color={disabled ? colors.textMuted : colors.onPrimary}
                />
            ) : (
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[
                        systemType.subhead,
                        {
                            fontWeight: '600',
                            color: disabled
                                ? colors.textMuted
                                : colors.onPrimary,
                        },
                    ]}
                >
                    {label}
                </Text>
            )}
        </Pressable>
    );
}
