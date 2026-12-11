import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
    Platform,
    RefreshControl,
    StyleSheet,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    type SharedValue,
    useAnimatedProps,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useHaptics } from '@/design/haptics';
import { useReducedMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';
import { brand } from '@/design/tokens';

/**
 * Pull to refresh with the Messora mark (docs/MOBILE.md, "Pull to
 * refresh"). One component for every list: a screen gives only
 * `refreshing` and `onRefresh`.
 *
 * - iOS: the native refresh control keeps the gesture and the list's
 *   resting inset but is drawn transparent. The "m" of the mark draws with
 *   the finger (strokes 1, 2, 3 from 4 to 65 dp), the dot pops in at
 *   65–72 dp with a light haptic; refreshing loops from the drawn mark
 *   (dot pulse with glow, the "m" fades and draws again, 1.2 s a loop).
 *   Reduce Motion: the drawing still follows the finger, no loop.
 * - Android has no overscroll to follow: the native circle stays, in the
 *   brand colours.
 */

/** The mark's box cropped to the "m" and the dot: `14 9 38 34`, 34 × 30 dp. */
const MARK_W = 34;
const MARK_H = 30;
/** Where the native control lets the list rest while refreshing. */
const REST = 60;
/** The pull that completes the mark (and the haptic). */
export const REFRESH_THRESHOLD = 72;
const DRAW_FROM = 4;
const DRAW_TO = 65;
const LOOP = 1200;

const M1 = 'M19 39V24a5 5 0 0 1 10 0v15';
const M2 = 'M29 24a5 5 0 0 1 10 0v15';
const M3 = 'M39 24a5 5 0 0 1 6-4.9';
const L1 = 45.71;
const L2 = 30.71;
const L3 = 8.84;
const L_TOTAL = L1 + L2 + L3;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function seg(v: number, from: number, to: number): number {
    'worklet';
    if (v <= from) return 0;
    if (v >= to) return 1;
    return (v - from) / (to - from);
}

function offset(drawn: number, before: number, len: number): number {
    'worklet';
    return len - Math.min(Math.max(drawn - before, 0), len);
}

/**
 * Where the list rests at its top, learnt from the offsets the scroll
 * view settles at (iOS reports only the raw content inset, not the one
 * the navigation bar adds). Pure, for tests.
 */
export function nextRestOffset(rest: number | null, settledAt: number): number {
    return rest === null ? settledAt : Math.min(rest, settledAt);
}

/** How far past its top the list is pulled, in dp. */
export function pullDistance(rest: number | null, y: number): number {
    return rest === null ? 0 : Math.max(0, rest - y);
}

type ScrollHandler = (e: NativeSyntheticEvent<NativeScrollEvent>) => void;

export type BrandRefresh = {
    /** For the scroll view's `refreshControl`. */
    refreshControl: React.ReactElement | undefined;
    /** Spread on the scroll view (iOS: follows the pull). */
    scrollProps: {
        onScroll?: ScrollHandler;
        onScrollBeginDrag?: ScrollHandler;
        onScrollEndDrag?: ScrollHandler;
        onMomentumScrollEnd?: ScrollHandler;
        scrollEventThrottle?: number;
    };
    /** Put first inside the scroll content (iOS; null elsewhere). */
    indicator: ReactNode;
};

/**
 * The refresh control, the scroll handlers and the mark for one list.
 * Pass the screen's own `onScroll` as `onScroll` to keep it.
 */
export function useBrandRefresh({
    refreshing,
    onRefresh,
    onScroll,
}: {
    refreshing: boolean;
    /** Undefined: no pull to refresh. */
    onRefresh?: () => void;
    onScroll?: ScrollHandler;
}): BrandRefresh {
    const { colors } = useTheme();
    const haptics = useHaptics();
    const pull = useSharedValue(0);
    const rest = useRef<number | null>(null);
    const dragging = useRef(false);
    const armed = useRef(false);
    const ios = Platform.OS === 'ios';
    const refreshingRef = useRef(refreshing);
    useEffect(() => {
        refreshingRef.current = refreshing;
    }, [refreshing]);

    const settle: ScrollHandler = useCallback((e) => {
        if (refreshingRef.current) return;
        rest.current = nextRestOffset(
            rest.current,
            e.nativeEvent.contentOffset.y,
        );
    }, []);
    const scrollProps = useMemo<BrandRefresh['scrollProps']>(() => {
        if (!ios || !onRefresh) return onScroll ? { onScroll } : {};
        return {
            scrollEventThrottle: 16,
            onScroll: (e) => {
                onScroll?.(e);
                const p = pullDistance(
                    rest.current,
                    e.nativeEvent.contentOffset.y,
                );
                pull.set(p);
                if (dragging.current && !refreshingRef.current) {
                    if (p >= REFRESH_THRESHOLD && !armed.current) {
                        armed.current = true;
                        haptics.tap();
                    } else if (p < DRAW_TO) {
                        armed.current = false;
                    }
                }
            },
            onScrollBeginDrag: (e) => {
                dragging.current = true;
                armed.current = false;
                // The first pull before the list ever settled starts at its top.
                if (rest.current === null) settle(e);
            },
            onScrollEndDrag: (e) => {
                dragging.current = false;
                if (e.nativeEvent.velocity?.y === 0) settle(e);
            },
            onMomentumScrollEnd: settle,
        };
    }, [ios, onRefresh, onScroll, pull, haptics, settle]);

    const refreshControl = onRefresh ? (
        <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            // iOS: the mark is drawn instead of the spinner.
            tintColor={ios ? 'transparent' : colors.primary}
            colors={[colors.primary, brand.mint]}
            progressBackgroundColor={colors.surface}
        />
    ) : undefined;

    const indicator =
        ios && onRefresh ? (
            <RefreshMark pull={pull} refreshing={refreshing} />
        ) : null;

    return { refreshControl, scrollProps, indicator };
}

/**
 * The "m" and the dot above the list's first row: drawn by the pull,
 * looping while refreshing.
 */
export function RefreshMark({
    pull,
    refreshing,
}: {
    pull: SharedValue<number>;
    refreshing: boolean;
}) {
    const { colors } = useTheme();
    const reduced = useReducedMotion();
    const loop = useSharedValue(0);
    const looping = useSharedValue(0);

    useEffect(() => {
        if (!refreshing) {
            cancelAnimation(loop);
            looping.set(0);
            return;
        }
        looping.set(1);
        loop.set(600);
        if (reduced) return;
        // From the drawn mark: pulse, fade, draw again; 1.2 s a loop.
        loop.set(
            withSequence(
                withTiming(LOOP, {
                    duration: LOOP - 600,
                    easing: Easing.linear,
                }),
                withRepeat(
                    withSequence(
                        withTiming(0, { duration: 0 }),
                        withTiming(LOOP, {
                            duration: LOOP,
                            easing: Easing.linear,
                        }),
                    ),
                    -1,
                ),
            ),
        );
        return () => cancelAnimation(loop);
    }, [refreshing, reduced, loop, looping]);

    const drawn = () => {
        'worklet';
        if (looping.value) {
            if (loop.value >= 600) return L_TOTAL;
            return L_TOTAL * Easing.inOut(Easing.quad)(loop.value / 600);
        }
        return L_TOTAL * seg(pull.value, DRAW_FROM, DRAW_TO);
    };
    const strokeOpacity = (before: number) => {
        'worklet';
        const fade = looping.value ? 1 - seg(loop.value, 1000, LOOP) : 1;
        return drawn() - before > 0.05 ? fade : 0;
    };

    const wrapStyle = useAnimatedStyle(() => ({
        opacity: looping.value ? 1 : seg(pull.value, 2, 16),
    }));
    // SVG shapes fade by strokeOpacity / fillOpacity, never `opacity`:
    // Reanimated writes `opacity` to the native view's layer, which an SVG
    // shape (drawn by its Svg) does not use, so the strokes stayed hidden.
    const m1 = useAnimatedProps(() => ({
        strokeDashoffset: offset(drawn(), 0, L1),
        strokeOpacity: strokeOpacity(0),
    }));
    const m2 = useAnimatedProps(() => ({
        strokeDashoffset: offset(drawn(), L1, L2),
        strokeOpacity: strokeOpacity(L1),
    }));
    const m3 = useAnimatedProps(() => ({
        strokeDashoffset: offset(drawn(), L1 + L2, L3),
        strokeOpacity: strokeOpacity(L1 + L2),
    }));
    const dot = useAnimatedProps(() => {
        if (looping.value) {
            const up = Easing.out(Easing.quad)(seg(loop.value, 600, 720));
            const down = Easing.out(Easing.cubic)(seg(loop.value, 720, 1000));
            return { r: 4 + 0.8 * up - 0.8 * down };
        }
        return {
            r:
                4 *
                Easing.out(Easing.back(2))(
                    seg(pull.value, DRAW_TO, REFRESH_THRESHOLD),
                ),
        };
    });
    const glow = useAnimatedProps(() => {
        if (!looping.value) return { r: 4, fillOpacity: 0 };
        const grow = Easing.out(Easing.cubic)(seg(loop.value, 600, 1000));
        const rise = seg(loop.value, 600, 720);
        const fall = Easing.in(Easing.quad)(seg(loop.value, 720, 1000));
        return { r: 4 + 5 * grow, fillOpacity: 0.45 * rise * (1 - fall) };
    });

    return (
        <View pointerEvents="none" style={styles.slot}>
            <Animated.View
                testID="refresh-mark"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={wrapStyle}
            >
                <Svg width={MARK_W} height={MARK_H} viewBox="14 9 38 34">
                    <AnimatedCircle
                        cx={47}
                        cy={17}
                        fill={brand.mint}
                        animatedProps={glow}
                    />
                    <AnimatedPath
                        d={M1}
                        fill="none"
                        stroke={colors.primary}
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray={[L1, L1 + 1]}
                        animatedProps={m1}
                    />
                    <AnimatedPath
                        d={M2}
                        fill="none"
                        stroke={colors.primary}
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray={[L2, L2 + 1]}
                        animatedProps={m2}
                    />
                    <AnimatedPath
                        d={M3}
                        fill="none"
                        stroke={colors.primary}
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray={[L3, L3 + 1]}
                        animatedProps={m3}
                    />
                    <AnimatedCircle
                        cx={47}
                        cy={17}
                        fill={brand.mint}
                        animatedProps={dot}
                    />
                </Svg>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    // Centred in the space the list rests down while refreshing.
    slot: {
        position: 'absolute',
        top: -(REST + MARK_H) / 2,
        left: 0,
        right: 0,
        height: MARK_H,
        alignItems: 'center',
    },
});
