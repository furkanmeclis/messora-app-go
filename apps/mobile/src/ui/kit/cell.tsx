import type { LucideIcon } from 'lucide-react-native';
import { memo, useRef, type ReactNode } from 'react';
import {
    Platform,
    Pressable,
    Text,
    View,
    type AccessibilityActionEvent,
    type AccessibilityActionInfo,
} from 'react-native';
import ReanimatedSwipeable, {
    type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';

import { MAX_FONT_SCALE, systemType } from './type';

/** Leading inset of the separator: the avatar column. */
export const CELL_INSET = 16 + 52 + 12;

/**
 * A list row for virtualized lists (FlashList), drawn in React Native with
 * the platform's metrics and system font: a leading view (an avatar), a
 * title with trailing meta (a time), a subtitle with trailing accessories
 * (badges), a pressed highlight and an optional long press.
 *
 * Grouped settings rows belong in `Form`/`FormItem` instead; `Cell` is
 * for long, live lists (conversations, contacts, notifications).
 */
export const Cell = memo(function Cell({
    leading,
    title,
    strong,
    meta,
    metaAccent,
    subtitle,
    accessories,
    selected,
    onPress,
    onLongPress,
    testID,
    accessibilityLabel,
    accessibilityHint,
    accessibilityActions,
    onAccessibilityAction,
}: {
    leading?: ReactNode;
    title: string;
    /** Bold title (unread). */
    strong?: boolean;
    meta?: string;
    /** The meta in the accent colour (unread). */
    metaAccent?: boolean;
    subtitle?: ReactNode;
    /** Badges and icons after the subtitle. */
    accessories?: ReactNode;
    selected?: boolean;
    onPress?: () => void;
    onLongPress?: () => void;
    testID?: string;
    accessibilityLabel?: string;
    accessibilityHint?: string;
    accessibilityActions?: AccessibilityActionInfo[];
    onAccessibilityAction?: (e: AccessibilityActionEvent) => void;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityHint={accessibilityHint}
            accessibilityState={{ selected }}
            accessibilityActions={accessibilityActions}
            onAccessibilityAction={onAccessibilityAction}
            onPress={onPress}
            onLongPress={onLongPress}
            delayLongPress={350}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingLeft: spacing.lg,
                paddingRight: spacing.lg,
                paddingVertical: 10,
                minHeight: 72,
                backgroundColor: selected
                    ? colors.primarySoft
                    : pressed && Platform.OS === 'ios'
                      ? colors.surfaceSunken
                      : colors.background,
            })}
        >
            {leading}
            <View style={{ flex: 1, gap: 2 }}>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'baseline',
                        gap: spacing.sm,
                    }}
                >
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            strong ? systemType.bodyStrong : systemType.body,
                            { color: colors.text, flex: 1 },
                        ]}
                    >
                        {title}
                    </Text>
                    {meta ? (
                        // The time never shrinks or wraps; the title
                        // (flex: 1) ellipsizes first.
                        <Text
                            numberOfLines={1}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    flexShrink: 0,
                                    color: metaAccent
                                        ? colors.primary
                                        : colors.textMuted,
                                    fontWeight: metaAccent ? '600' : '400',
                                },
                            ]}
                        >
                            {meta}
                        </Text>
                    ) : null}
                </View>
                {subtitle || accessories ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            minHeight: 20,
                        }}
                    >
                        <View style={{ flex: 1 }}>
                            {typeof subtitle === 'string' ? (
                                <Text
                                    numberOfLines={2}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {subtitle}
                                </Text>
                            ) : (
                                subtitle
                            )}
                        </View>
                        {accessories}
                    </View>
                ) : null}
            </View>
        </Pressable>
    );
});

/** A hairline between cells, inset past the avatar. */
export function CellSeparator({ inset = CELL_INSET }: { inset?: number }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                height: Platform.OS === 'ios' ? 0.5 : 1,
                marginLeft: inset,
                backgroundColor: colors.border,
            }}
        />
    );
}

/** A count in the accent colour (unread messages). */
export function CountBadge({
    count,
    muted,
}: {
    count: number;
    /** Grey instead of the accent. */
    muted?: boolean;
}) {
    const { colors } = useTheme();
    if (count <= 0) return null;
    const label = count > 999 ? '999+' : String(count);
    return (
        <View
            style={{
                minWidth: 20,
                // Grows with large text instead of clipping the count.
                minHeight: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: muted ? colors.textMuted : colors.primary,
            }}
        >
            <Text
                maxFontSizeMultiplier={1.2}
                style={{
                    color: colors.onPrimary,
                    fontSize: 12,
                    lineHeight: 15,
                    fontWeight: '700',
                    fontVariant: ['tabular-nums'],
                    textAlign: 'center',
                    includeFontPadding: false,
                }}
            >
                {label}
            </Text>
        </View>
    );
}

export type SwipeAction = {
    key: string;
    label: string;
    icon: LucideIcon;
    /** Background colour of the action. */
    color: string;
    onPress: () => void;
};

function ActionButton({
    action,
    close,
}: {
    action: SwipeAction;
    close: () => void;
}) {
    const Icon = action.icon;
    return (
        <Pressable
            role="button"
            accessibilityLabel={action.label}
            onPress={() => {
                close();
                action.onPress();
            }}
            style={{
                width: 84,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                backgroundColor: action.color,
            }}
        >
            <Icon color="#FFFFFF" size={22} />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={[systemType.caption, { color: '#FFFFFF' }]}
            >
                {action.label}
            </Text>
        </Pressable>
    );
}

/** How far a cell moves sideways before its swipe starts. */
const SWIPE_SLOP = Platform.OS === 'android' ? 20 : 10;

/**
 * Swipe actions on a cell, as in Mail and WhatsApp: `leading` actions are
 * revealed by swiping right, `trailing` ones by swiping left. Give the
 * same actions to the cell's `accessibilityActions` too: screen readers
 * cannot swipe.
 */
export function SwipeCell({
    leading = [],
    trailing = [],
    children,
}: {
    leading?: SwipeAction[];
    trailing?: SwipeAction[];
    children: ReactNode;
}) {
    const ref = useRef<SwipeableMethods>(null);
    const haptics = useHaptics();
    const close = () => ref.current?.close();
    if (!leading.length && !trailing.length) return <>{children}</>;
    return (
        <ReanimatedSwipeable
            ref={ref}
            friction={1.6}
            // Android: a clearer sideways move first, so the list scrolls.
            dragOffsetFromLeft={SWIPE_SLOP}
            dragOffsetFromRight={-SWIPE_SLOP}
            leftThreshold={48}
            rightThreshold={48}
            overshootLeft={false}
            overshootRight={false}
            onSwipeableWillOpen={() => haptics.selection()}
            renderLeftActions={
                leading.length
                    ? () => (
                          <View style={{ flexDirection: 'row' }}>
                              {leading.map((a) => (
                                  <ActionButton
                                      key={a.key}
                                      action={a}
                                      close={close}
                                  />
                              ))}
                          </View>
                      )
                    : undefined
            }
            renderRightActions={
                trailing.length
                    ? () => (
                          <View style={{ flexDirection: 'row' }}>
                              {trailing.map((a) => (
                                  <ActionButton
                                      key={a.key}
                                      action={a}
                                      close={close}
                                  />
                              ))}
                          </View>
                      )
                    : undefined
            }
        >
            {children}
        </ReanimatedSwipeable>
    );
}
