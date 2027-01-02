import { BottomSheet, RNHostView } from '@expo/ui';
import { imePadding } from '@expo/ui/jetpack-compose/modifiers';
import { Check, ChevronLeft, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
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
import { touchSlop } from '@/design/tokens';
import { useT } from '@/i18n/i18n';

import { SheetActions, SheetButton } from './button';
import { IconBox, type IconTone } from './icon-box';
import { ErrorNotice } from './notice';
import { useCountSheet } from './open-sheets';
import { RevealProvider, useRevealRoot } from './reveal';
import { systemType } from './type';

export type SheetSize = 'auto' | 'half' | 'full';

/** A sheet's own button (Save, Apply, Done), always in view at its foot. */
export type SheetAction = {
    label: string;
    /** A check mark unless given. */
    icon?: LucideIcon;
    destructive?: boolean;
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
 * - The header is the same everywhere: the `icon` in its tinted box, the
 *   title with a short `subtitle` under it, and the close button.
 * - `action` is the main button. It stays at the foot, above the keyboard,
 *   while the content scrolls; `secondaryAction` stands to its left.
 * - The content scrolls by itself, ends above the keyboard and the home
 *   indicator, and has even side padding. For a virtualised list (or any
 *   content with its own scroll view) pass `scroll={false}`.
 * - `footer` is for anything else that stays in view under the content.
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
    icon,
    iconTone,
    leading,
    size = 'auto',
    action,
    secondaryAction,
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
    /** On a second page of the sheet: a back button before the title. */
    onBack?: () => void;
    title?: string;
    /** A short muted line under the title. */
    subtitle?: string;
    /** What the sheet is about, in a tinted box before the title. */
    icon?: LucideIcon;
    /** What the icon's colour says (`danger` for deleting). */
    iconTone?: IconTone;
    /** In place of `icon`: an avatar, Ora's mark, an `IconBox` of your own. */
    leading?: ReactNode;
    size?: SheetSize;
    action?: SheetAction;
    /** To the left of `action`: what gives up, or the other answer. */
    secondaryAction?: SheetAction;
    /** Something small before the close button (the steps of a flow). */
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
                    {title || headerRight || leading || onBack ? (
                        <SheetHeader
                            title={title}
                            subtitle={subtitle}
                            leading={
                                leading ??
                                (icon ? (
                                    <IconBox
                                        icon={icon}
                                        tone={iconTone}
                                        size={46}
                                    />
                                ) : null)
                            }
                            onClose={onClose}
                            onBack={onBack}
                            right={headerRight}
                        />
                    ) : (
                        <View style={{ height: android ? 0 : spacing.xl }} />
                    )}
                    {body}
                    {error || footer || action || secondaryAction ? (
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
                            {action || secondaryAction ? (
                                <SheetActions>
                                    {secondaryAction ? (
                                        <FootButton
                                            {...secondaryAction}
                                            plain
                                        />
                                    ) : null}
                                    {action ? <FootButton {...action} /> : null}
                                </SheetActions>
                            ) : null}
                        </View>
                    ) : null}
                </View>
            </RNHostView>
        </BottomSheet>
    );
}

function FootButton({
    icon,
    plain,
    ...action
}: SheetAction & { plain?: boolean }) {
    return (
        <SheetButton
            {...action}
            icon={icon ?? (plain ? X : Check)}
            plain={plain}
            size="main"
        />
    );
}

function HeaderTap({
    icon: Glyph,
    label,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    label: string;
    onPress: () => void;
    testID: string;
}) {
    const { colors } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={label}
            hitSlop={{ ...touchSlop(40), left: 4, right: 4 }}
            onPress={onPress}
            style={({ pressed }) => ({
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.sheetCard,
                opacity: pressed ? 0.6 : 1,
            })}
        >
            <Glyph color={colors.text} size={20} strokeWidth={2.25} />
        </Pressable>
    );
}

function SheetHeader({
    title,
    subtitle,
    leading,
    onClose,
    onBack,
    right,
}: {
    title?: string;
    subtitle?: string;
    leading?: ReactNode;
    onClose: () => void;
    onBack?: () => void;
    right?: ReactNode;
}) {
    const { colors, spacing } = useTheme();
    const t = useT();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingTop: Platform.OS === 'ios' ? spacing.lg : 0,
                paddingBottom: spacing.md,
            }}
        >
            {onBack ? (
                <HeaderTap
                    testID="sheet-back"
                    icon={ChevronLeft}
                    label={t('common.back')}
                    onPress={onBack}
                />
            ) : null}
            {leading}
            <View style={{ flex: 1 }}>
                {title ? (
                    <Text
                        role="heading"
                        numberOfLines={2}
                        maxFontSizeMultiplier={1.6}
                        style={[systemType.headline, { color: colors.text }]}
                    >
                        {title}
                    </Text>
                ) : null}
                {subtitle ? (
                    <Text
                        maxFontSizeMultiplier={1.6}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {right}
            <HeaderTap
                testID="sheet-close"
                icon={X}
                label={t('common.close')}
                onPress={onClose}
            />
        </View>
    );
}
