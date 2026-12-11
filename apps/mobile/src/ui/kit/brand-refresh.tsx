import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import {
    Platform,
    RefreshControl,
    StyleSheet,
    View,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useHaptics } from '@/design/haptics';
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
 *   65–72 dp with a light haptic; while refreshing the drawn mark stays.
 *   (The design's refresh loop, a dot pulse while the "m" draws again,
 *   is for a later version: see below why the mark is drawn by React.)
 * - Android has no overscroll to follow: the native circle stays, in the
 *   brand colours.
 */

/**
 * The branded mark on iOS. Off in 1.0.1: on the iPad simulator it drew only
 * right after launch in the light theme (never in dark, nor after a theme
 * change), so iOS uses the native spinner in the brand colour for now.
 */
export const BRAND_MARK = false;

/** The mark's box cropped to the "m" and the dot: `14 9 38 34`, 34 × 30 dp. */
const MARK_W = 34;
const MARK_H = 30;
/** Where the native control lets the list rest while refreshing. */
const REST = 60;
/** The pull that completes the mark (and the haptic). */
export const REFRESH_THRESHOLD = 72;
const DRAW_FROM = 4;
const DRAW_TO = 65;

const M1 = 'M19 39V24a5 5 0 0 1 10 0v15';
const M2 = 'M29 24a5 5 0 0 1 10 0v15';
const M3 = 'M39 24a5 5 0 0 1 6-4.9';
/** Where the strokes start and end across the mark, in points (caps in). */
const INK_FROM = 2.5;
const INK_TO = 29.8;

function seg(v: number, from: number, to: number): number {
    if (v <= from) return 0;
    if (v >= to) return 1;
    return (v - from) / (to - from);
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
    refreshing: queryRefreshing,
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
    // The pull, rounded to 2 dp: the mark re-renders with it. Reanimated's
    // updates to the mark's SVG and its clip did not reach the screen
    // (only the dot showed); React's renders do.
    const [pull, setPull] = useState(0);
    const rest = useRef<number | null>(null);
    const dragging = useRef(false);
    const armed = useRef(false);
    const ios = Platform.OS === 'ios';
    const mark = ios && BRAND_MARK;
    // Only a refresh the user pulled for shows: a background refetch would
    // otherwise hold the list down (the gap above the first row) and loop
    // the mark. It ends when the query's refetch ends, or soon if the data
    // came back before the query ever reported one.
    const [pulled, setPulled] = useState(false);
    const seen = useRef(false);
    useEffect(() => {
        if (!pulled) return;
        if (queryRefreshing) {
            seen.current = true;
            return;
        }
        if (seen.current) {
            seen.current = false;
            setPulled(false);
            return;
        }
        const quiet = setTimeout(() => setPulled(false), 1500);
        return () => clearTimeout(quiet);
    }, [pulled, queryRefreshing]);
    const refreshing = pulled;
    const startRefresh = useMemo(
        () =>
            onRefresh
                ? () => {
                      seen.current = false;
                      setPulled(true);
                      onRefresh();
                  }
                : undefined,
        [onRefresh],
    );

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
        if (!mark || !onRefresh) return onScroll ? { onScroll } : {};
        return {
            scrollEventThrottle: 16,
            onScroll: (e) => {
                onScroll?.(e);
                const p = pullDistance(
                    rest.current,
                    e.nativeEvent.contentOffset.y,
                );
                setPull(Math.min(Math.round(p / 2) * 2, DRAW_TO + 16));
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
    }, [mark, onRefresh, onScroll, haptics, settle]);

    const refreshControl = onRefresh ? (
        <RefreshControl
            refreshing={refreshing}
            onRefresh={startRefresh}
            // With the mark, it is drawn instead of the spinner.
            tintColor={mark ? 'transparent' : colors.primary}
            colors={[colors.primary, brand.mint]}
            progressBackgroundColor={colors.surface}
        />
    ) : undefined;

    const indicator =
        mark && onRefresh ? (
            <RefreshMark pull={pull} refreshing={refreshing} />
        ) : null;

    return { refreshControl, scrollProps, indicator };
}

/**
 * The "m" and the dot above the list's first row: uncovered left to right
 * by the pull, whole while refreshing.
 */
export function RefreshMark({
    pull,
    refreshing,
}: {
    pull: number;
    refreshing: boolean;
}) {
    const { colors } = useTheme();
    const drawn = refreshing ? 1 : seg(pull, DRAW_FROM, DRAW_TO);
    const pop = refreshing ? 1 : seg(pull, DRAW_TO, REFRESH_THRESHOLD);
    // Ease out with a small overshoot, as the design's dot pop.
    const t = 1 - pop;
    const dot = 4 * (1 - t * t * (3 * t - 2));
    const opacity = refreshing ? 1 : seg(pull, 2, 16);
    return (
        <View pointerEvents="none" style={styles.slot}>
            <View
                testID="refresh-mark"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={[styles.mark, { opacity }]}
            >
                <View
                    style={[
                        styles.ink,
                        {
                            width:
                                drawn > 0
                                    ? INK_FROM + (INK_TO - INK_FROM) * drawn
                                    : 0,
                        },
                    ]}
                >
                    <Svg width={MARK_W} height={MARK_H} viewBox="14 9 38 34">
                        <Path
                            d={`${M1}${M2}${M3}`}
                            fill="none"
                            stroke={colors.primary}
                            strokeWidth={4.5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </Svg>
                </View>
                {dot > 0.05 ? (
                    <Svg
                        width={MARK_W}
                        height={MARK_H}
                        viewBox="14 9 38 34"
                        style={StyleSheet.absoluteFill}
                    >
                        <Circle cx={47} cy={17} r={dot} fill={brand.mint} />
                    </Svg>
                ) : null}
            </View>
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
    mark: { width: MARK_W, height: MARK_H },
    ink: {
        height: MARK_H,
        overflow: 'hidden',
    },
});
