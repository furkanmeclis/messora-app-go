import { Plus, type LucideIcon } from 'lucide-react-native';
import {
    useCallback,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
    type ReactNode,
    type Ref,
} from 'react';
import {
    BackHandler,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';
import { OverKeyboardView } from 'react-native-keyboard-controller';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHaptics } from '@/design/haptics';
import { useReducedMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { systemType } from '@/ui/kit';

import {
    BAR,
    holdLayout,
    holdTarget,
    reactionChoices,
    SLIDE_MIN,
    type HoldTarget,
    type Rect,
} from './hold-logic';

export type HoldAction = {
    id: string;
    label: string;
    icon: LucideIcon;
    destructive?: boolean;
    onPress: () => void;
};

/** A message held down: where it is, how it looks and what can be done. */
export type HoldRequest = {
    key: string;
    /** When it was held: the same message can be held again at once. */
    at?: number;
    /** Missing when a screen reader opens the menu. */
    rect?: Rect;
    outbound: boolean;
    /** The message as drawn in the thread. */
    copy: ReactNode;
    actions: HoldAction[];
    reactions?: {
        /** The business's own reaction ('' for none). */
        mine: string;
        onPick: (emoji: string) => void;
        /** Opens the rest of the emojis. */
        onMore: () => void;
    };
};

/** The finger that opened the menu goes on over it. */
export type HoldHandle = {
    move: (x: number, y: number) => void;
    release: (x: number, y: number) => void;
};

/**
 * What the bubbles hold on to: opens the menu, and passes the finger on to
 * it while it is there. Stays the same for as long as the chat is open.
 */
export function createHold(open: (request: HoldRequest) => void) {
    let menu: HoldHandle | null = null;
    return {
        attach: (handle: HoldHandle | null) => {
            menu = handle;
        },
        open: (request: HoldRequest) => open({ ...request, at: Date.now() }),
        move: (x: number, y: number) => menu?.move(x, y),
        release: (x: number, y: number) => menu?.release(x, y),
    };
}

const OUT_MS = 130;

/**
 * The long-press menu of a message, as in WhatsApp: the rest dims, the
 * message lifts, the reactions sit above it and the actions below. The
 * finger can stay down and slide to a choice, or let go and tap. Drawn
 * over the keyboard, which stays open.
 */
export function HoldMenu({
    request,
    onClosed,
    handle,
}: {
    request: HoldRequest | null;
    onClosed: () => void;
    /** Gets the menu's end of `createHold` (its `attach`). */
    handle?: Ref<HoldHandle>;
}) {
    return (
        <OverKeyboardView visible={Boolean(request)}>
            {request ? (
                <Open
                    key={`${request.key} ${request.at ?? 0}`}
                    request={request}
                    onClosed={onClosed}
                    handle={handle}
                />
            ) : (
                <View />
            )}
        </OverKeyboardView>
    );
}

function Open({
    request,
    onClosed,
    handle,
}: {
    request: HoldRequest;
    onClosed: () => void;
    handle?: Ref<HoldHandle>;
}) {
    const t = useT();
    const { colors, scheme } = useTheme();
    const haptics = useHaptics();
    const still = useReducedMotion();
    const insets = useSafeAreaInsets();
    const win = useWindowDimensions();
    const { reactions, actions, outbound } = request;
    const mine = reactions?.mine;
    const emojis = useMemo(
        () => (mine === undefined ? [] : reactionChoices(mine)),
        [mine],
    );
    const choices = reactions ? emojis.length + 1 : 0;
    const rowHeight = Math.round(
        46 * Math.min(1.5, Math.max(1, win.fontScale)),
    );
    const rect = request.rect ?? {
        x: outbound ? win.width - 12 - 240 : 12,
        y: win.height / 3,
        width: 240,
        height: 120,
    };
    const layout = holdLayout({
        rect,
        screen: {
            width: win.width,
            height: win.height,
            top: insets.top,
            bottom: insets.bottom,
        },
        outbound,
        choices,
        rows: actions.length,
        rowHeight,
    });
    const [over, setOver] = useState<HoldTarget | null>(null);
    const overRef = useRef<HoldTarget | null>(null);
    const start = useRef<{ x: number; y: number } | null>(null);
    const slid = useRef(false);
    const done = useRef(false);
    const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(leaving.current), []);

    const shown = useSharedValue(still ? 1 : 0);
    useEffect(() => {
        shown.set(
            still
                ? 1
                : withSpring(1, { damping: 22, stiffness: 320, mass: 0.7 }),
        );
    }, [shown, still]);

    const close = useCallback(
        (then?: () => void) => {
            if (done.current) return;
            done.current = true;
            shown.set(still ? 0 : withTiming(0, { duration: OUT_MS }));
            then?.();
            leaving.current = setTimeout(onClosed, still ? 0 : OUT_MS);
        },
        [shown, still, onClosed],
    );
    const choose = useCallback(
        (target: HoldTarget) => {
            if (target.kind === 'action') {
                const a = actions[target.index];
                if (a) close(a.onPress);
            } else if (reactions) {
                const emoji = emojis[target.index];
                close(emoji ? () => reactions.onPick(emoji) : reactions.onMore);
            }
        },
        [actions, reactions, emojis, close],
    );

    useImperativeHandle(
        handle,
        () => ({
            move: (x, y) => {
                start.current ??= { x, y };
                if (
                    !slid.current &&
                    Math.hypot(x - start.current.x, y - start.current.y) <
                        SLIDE_MIN
                )
                    return;
                slid.current = true;
                const next = holdTarget(layout, choices, x, y);
                const now = overRef.current;
                if (next?.kind === now?.kind && next?.index === now?.index)
                    return;
                overRef.current = next;
                setOver(next);
                if (next) haptics.selection();
            },
            release: () => {
                const target = overRef.current;
                overRef.current = null;
                setOver(null);
                if (slid.current && target) choose(target);
            },
        }),
        [layout, choices, choose, haptics],
    );

    // Android's back closes the menu, not the chat.
    useEffect(() => {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            close();
            return true;
        });
        return () => sub.remove();
    }, [close]);

    const dy = rect.y - layout.bubble.y;
    const backdrop = useAnimatedStyle(() => ({ opacity: shown.value }));
    const lift = useAnimatedStyle(() => ({
        transform: [{ translateY: dy * (1 - shown.value) }],
    }));
    const pop = useAnimatedStyle(() => ({
        opacity: shown.value,
        transform: [{ scale: 0.7 + 0.3 * shown.value }],
    }));
    const raised = useMemo(
        () => ({
            backgroundColor: scheme === 'dark' ? '#26272F' : '#FFFFFF',
            ...Platform.select({
                ios: {
                    shadowColor: '#000',
                    shadowOpacity: 0.22,
                    shadowRadius: 16,
                    shadowOffset: { width: 0, height: 6 },
                },
                android: { elevation: 8 },
            }),
        }),
        [scheme],
    );
    const origin = outbound ? 'right' : 'left';

    return (
        <View
            testID="hold-menu"
            accessibilityViewIsModal
            onAccessibilityEscape={() => close()}
            style={StyleSheet.absoluteFill}
        >
            <Animated.View style={[StyleSheet.absoluteFill, backdrop]}>
                <Pressable
                    testID="hold-backdrop"
                    role="button"
                    accessibilityLabel={t('common.close')}
                    onPress={() => close()}
                    style={[
                        StyleSheet.absoluteFill,
                        {
                            backgroundColor:
                                scheme === 'dark'
                                    ? 'rgba(0,0,0,0.66)'
                                    : 'rgba(12,14,28,0.42)',
                        },
                    ]}
                />
            </Animated.View>
            <Animated.View
                pointerEvents="none"
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={[
                    {
                        position: 'absolute',
                        // Wider than the message: its tail, and its text must
                        // not wrap anew for half a pixel.
                        left: layout.bubble.x - (outbound ? 40 : 10),
                        top: layout.bubble.y,
                        width: layout.bubble.width + 50,
                        height: layout.bubble.height,
                        paddingLeft: outbound ? 40 : 10,
                        paddingRight: outbound ? 10 : 40,
                        overflow:
                            layout.bubble.height < rect.height
                                ? 'hidden'
                                : 'visible',
                        alignItems: outbound ? 'flex-end' : 'flex-start',
                    },
                    lift,
                ]}
            >
                {request.copy}
            </Animated.View>
            {reactions && layout.bar ? (
                <Animated.View
                    testID="reaction-bar"
                    style={[
                        raised,
                        {
                            position: 'absolute',
                            left: layout.bar.x,
                            top: layout.bar.y,
                            width: layout.bar.width,
                            height: layout.bar.height,
                            borderRadius: layout.bar.height / 2,
                            paddingHorizontal: BAR.padding,
                            flexDirection: 'row',
                            alignItems: 'center',
                            transformOrigin: `${origin} bottom`,
                        },
                        pop,
                    ]}
                >
                    {emojis.map((emoji, i) => {
                        const on =
                            over?.kind === 'reaction' && over.index === i;
                        const mine = emoji === reactions.mine;
                        return (
                            <Pressable
                                key={emoji}
                                testID={`react-${emoji}`}
                                role="button"
                                accessibilityLabel={
                                    mine
                                        ? `${emoji}, ${t('inbox.chat.removeReaction')}`
                                        : t('inbox.chat.reactWith', { emoji })
                                }
                                accessibilityState={{ selected: mine }}
                                onPress={() =>
                                    choose({ kind: 'reaction', index: i })
                                }
                                style={{
                                    flex: 1,
                                    height: 44,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                }}
                            >
                                <View
                                    style={{
                                        width: 40,
                                        height: 40,
                                        borderRadius: 20,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        backgroundColor: mine
                                            ? colors.primarySoft
                                            : 'transparent',
                                        transform: on
                                            ? [
                                                  { translateY: -14 },
                                                  { scale: 1.4 },
                                              ]
                                            : [],
                                    }}
                                >
                                    <Text
                                        allowFontScaling={false}
                                        style={{ fontSize: 27, lineHeight: 34 }}
                                    >
                                        {emoji}
                                    </Text>
                                </View>
                            </Pressable>
                        );
                    })}
                    <Pressable
                        testID="react-more"
                        role="button"
                        accessibilityLabel={t('inbox.chat.moreReactions')}
                        onPress={() =>
                            choose({ kind: 'reaction', index: emojis.length })
                        }
                        style={{
                            flex: 1,
                            height: 44,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <View
                            style={{
                                width: 34,
                                height: 34,
                                borderRadius: 17,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor:
                                    over?.kind === 'reaction' &&
                                    over.index === emojis.length
                                        ? colors.primarySoft
                                        : scheme === 'dark'
                                          ? '#3A3B46'
                                          : '#ECEDF3',
                            }}
                        >
                            <Plus color={colors.text} size={20} />
                        </View>
                    </Pressable>
                </Animated.View>
            ) : null}
            <Animated.View
                style={[
                    raised,
                    {
                        position: 'absolute',
                        left: layout.menu.x,
                        top: layout.menu.y,
                        width: layout.menu.width,
                        height: layout.menu.height,
                        borderRadius: 14,
                        transformOrigin: `${origin} top`,
                    },
                    pop,
                ]}
            >
                <ScrollView
                    bounces={false}
                    style={{ borderRadius: 14 }}
                    scrollEnabled={
                        actions.length * rowHeight > layout.menu.height
                    }
                >
                    {actions.map((a, i) => {
                        const on = over?.kind === 'action' && over.index === i;
                        const tint = a.destructive
                            ? colors.danger
                            : colors.text;
                        return (
                            <Pressable
                                key={a.id}
                                testID={`hold-${a.id}`}
                                role="button"
                                accessibilityLabel={a.label}
                                onPress={() =>
                                    choose({ kind: 'action', index: i })
                                }
                                style={({ pressed }) => ({
                                    height: rowHeight,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 12,
                                    paddingHorizontal: 16,
                                    borderTopWidth: i
                                        ? StyleSheet.hairlineWidth
                                        : 0,
                                    borderTopColor: colors.border,
                                    backgroundColor:
                                        on || pressed
                                            ? colors.primarySoft
                                            : 'transparent',
                                })}
                            >
                                <Text
                                    numberOfLines={1}
                                    maxFontSizeMultiplier={1.5}
                                    style={[
                                        systemType.body,
                                        { color: tint, flex: 1 },
                                    ]}
                                >
                                    {a.label}
                                </Text>
                                <a.icon color={tint} size={20} />
                            </Pressable>
                        );
                    })}
                </ScrollView>
            </Animated.View>
        </View>
    );
}
