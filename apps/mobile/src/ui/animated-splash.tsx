import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Appearance, StyleSheet } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    interpolateColor,
    useAnimatedProps,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/design/motion';
import { brand } from '@/design/tokens';

/**
 * The launch animation: the Messora mark forms as in the promo film's end
 * card. The mint dot is already there (it is the native splash, so the
 * hand-over has no flash), it pulses once, the "m" draws and its last
 * stroke runs into the dot, the bubble fills underneath. Then the splash
 * fades out over the first screen.
 *
 * Mount it once, above everything, in the root layout. It hides the native
 * splash itself on its first layout, so remove the root layout's own
 * `SplashScreen.hideAsync()` call. See SPLASH.md.
 */

/** The native splash: `expo-splash-screen` image width and backgrounds. */
export const SPLASH_SIZE = 120;
export const SPLASH_BACKGROUND = {
    light: brand.fog, // #F4F6FB, BRAND_FOG in app.config.ts
    dark: brand.night, // #0B1220, BRAND_NIGHT in app.config.ts
} as const;

/** Timeline in ms (full mode). SPLASH.md lists the same numbers. */
export const SPLASH_TIMELINE = {
    /** The dot pops 4 → 4.8 → 4 and a glow ring fades out around it. */
    dotPeak: 120,
    dotSettle: 320,
    glowEnd: 420,
    /** The "m" draws along its three strokes, the last one into the dot. */
    drawStart: 120,
    drawEnd: 720,
    /** Light theme: the strokes turn from indigo to white as the bubble fills. */
    whiteStart: 560,
    whiteEnd: 780,
    /** The bubble fades in and grows 0.86 → 1 under the "m". */
    bubbleStart: 520,
    bubbleOpaque: 700,
    bubbleEnd: 900,
    /** The mark is whole; the splash may leave from here. */
    formed: 1000,
    /** Fade out over the first screen; the mark grows 1 → 1.08. */
    exit: 200,
    /** Reduced motion: the bubble and "m" fade in, then a plain fade out. */
    staticIn: 150,
    staticExit: 150,
} as const;

/** The mark's geometry, apps/web/src/components/messora-logo.tsx (64-unit box). */
const BUBBLE =
    'M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z';
/**
 * The "m" as three strokes so each dashes on its own: native renderers
 * don't all continue a dash pattern across sub-paths. Lengths in units.
 */
const M1 = 'M19 39V24a5 5 0 0 1 10 0v15';
const M2 = 'M29 24a5 5 0 0 1 10 0v15';
const M3 = 'M39 24a5 5 0 0 1 6-4.9';
const L1 = 45.71;
const L2 = 30.71;
const L3 = 8.84;
const L_TOTAL = L1 + L2 + L3;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function seg(t: number, from: number, to: number): number {
    'worklet';
    if (t <= from) return 0;
    if (t >= to) return 1;
    return (t - from) / (to - from);
}

/** How much of one stroke is drawn when `drawn` units of the "m" are. */
function strokeOffset(drawn: number, before: number, len: number): number {
    'worklet';
    const visible = Math.min(Math.max(drawn - before, 0), len);
    return len - visible;
}

export type SplashMode =
    /** Cold start: the whole animation. */
    | 'full'
    /** Warm start, or opened from a push or a link: the same, 3× faster. */
    | 'short';

export function AnimatedSplash({
    ready,
    onDone,
    mode = 'full',
    maxHoldAfterReady = 450,
}: {
    /** True once the first screen can show (fonts, preferences, workspaces). */
    ready: boolean;
    /** Called after the fade-out; unmount the splash then. */
    onDone: () => void;
    mode?: SplashMode;
    /**
     * Once `ready`, the mark finishes forming within this many ms (the rest
     * of the animation speeds up), then the splash fades out. 0 = leave at
     * once, mid-animation.
     */
    maxHoldAfterReady?: number;
}) {
    const reduced = useReducedMotion();
    const still = reduced;
    // The native splash follows the phone's setting, before the app's own
    // theme choice is applied; keep that for the splash's whole life.
    const [scheme] = useState<'light' | 'dark'>(() =>
        Appearance.getColorScheme() === 'dark' ? 'dark' : 'light',
    );
    const dark = scheme === 'dark';
    const background = SPLASH_BACKGROUND[scheme];
    const bubbleColor = dark ? brand.indigoBright : brand.indigo;
    // On Night the strokes are white from the start; on Fog white would not
    // show, so they draw in indigo and turn white as the bubble fills.
    const strokeFrom = dark ? '#FFFFFF' : bubbleColor;

    const T = SPLASH_TIMELINE;
    const t = useSharedValue(0);
    const exit = useSharedValue(0);
    const [started, setStarted] = useState(false);
    const [formed, setFormed] = useState(false);
    const leaving = useRef(false);

    const markFormed = useCallback(() => setFormed(true), []);

    // First layout: the dot is on screen exactly where the native splash
    // draws it, so the native splash can go and the timeline can start.
    const onLayout = useCallback(() => {
        if (started) return;
        setStarted(true);
        requestAnimationFrame(() => {
            SplashScreen.hideAsync().catch(() => undefined);
        });
    }, [started]);

    useEffect(() => {
        if (!started) return;
        const duration = still
            ? T.staticIn
            : mode === 'short'
              ? T.formed / 3
              : T.formed;
        t.set(
            withTiming(
                T.formed,
                { duration, easing: Easing.linear },
                (finished) => {
                    if (finished) scheduleOnRN(markFormed);
                },
            ),
        );
        return () => cancelAnimation(t);
    }, [started, still, mode, t, T.formed, T.staticIn, markFormed]);

    // Ready early: finish forming within maxHoldAfterReady.
    useEffect(() => {
        if (!started || !ready || formed || still) return;
        const left = T.formed - t.get();
        if (left <= 0) return;
        const speed = mode === 'short' ? 1 / 3 : 1;
        if (left * speed <= maxHoldAfterReady) return;
        cancelAnimation(t);
        t.set(
            withTiming(
                T.formed,
                { duration: maxHoldAfterReady, easing: Easing.linear },
                (finished) => {
                    if (finished) scheduleOnRN(markFormed);
                },
            ),
        );
    }, [
        started,
        ready,
        formed,
        still,
        mode,
        maxHoldAfterReady,
        t,
        T.formed,
        markFormed,
    ]);

    // Formed and ready: leave.
    useEffect(() => {
        if (!formed || !ready || leaving.current) return;
        leaving.current = true;
        exit.set(
            withTiming(
                1,
                {
                    duration: still ? T.staticExit : T.exit,
                    easing: Easing.out(Easing.cubic),
                },
                (finished) => {
                    if (finished) scheduleOnRN(onDone);
                },
            ),
        );
    }, [formed, ready, still, exit, onDone, T.exit, T.staticExit]);

    const overlayStyle = useAnimatedStyle(() => ({
        opacity: 1 - exit.value,
    }));
    const markStyle = useAnimatedStyle(() => ({
        transform: [{ scale: still ? 1 : 1 + 0.08 * exit.value }],
    }));
    const bubbleStyle = useAnimatedStyle(() => {
        if (still)
            return {
                opacity: seg(t.value, 0, T.formed),
                transform: [{ scale: 1 }],
            };
        const fade = seg(t.value, T.bubbleStart, T.bubbleOpaque);
        const grow = Easing.out(Easing.exp)(
            seg(t.value, T.bubbleStart, T.bubbleEnd),
        );
        return { opacity: fade, transform: [{ scale: 0.86 + 0.14 * grow }] };
    });

    const drawn = (v: number) => {
        'worklet';
        if (still) return L_TOTAL;
        return (
            L_TOTAL * Easing.inOut(Easing.quad)(seg(v, T.drawStart, T.drawEnd))
        );
    };
    const strokeColor = (v: number) => {
        'worklet';
        if (dark || still) return '#FFFFFF';
        return interpolateColor(
            seg(v, T.whiteStart, T.whiteEnd),
            [0, 1],
            [strokeFrom, '#FFFFFF'],
        );
    };
    const strokeOpacity = (v: number, before: number) => {
        'worklet';
        if (still) return seg(v, 0, T.formed);
        // A zero-length dash with a round cap would still draw a dot.
        return drawn(v) - before > 0.05 ? 1 : 0;
    };

    const m1Props = useAnimatedProps(() => ({
        strokeDashoffset: strokeOffset(drawn(t.value), 0, L1),
        stroke: strokeColor(t.value),
        strokeOpacity: strokeOpacity(t.value, 0),
    }));
    const m2Props = useAnimatedProps(() => ({
        strokeDashoffset: strokeOffset(drawn(t.value), L1, L2),
        stroke: strokeColor(t.value),
        strokeOpacity: strokeOpacity(t.value, L1),
    }));
    const m3Props = useAnimatedProps(() => ({
        strokeDashoffset: strokeOffset(drawn(t.value), L1 + L2, L3),
        stroke: strokeColor(t.value),
        strokeOpacity: strokeOpacity(t.value, L1 + L2),
    }));
    const dotProps = useAnimatedProps(() => {
        if (still) return { r: 4 };
        const up = Easing.out(Easing.quad)(seg(t.value, 0, T.dotPeak));
        const down = Easing.out(Easing.cubic)(
            seg(t.value, T.dotPeak, T.dotSettle),
        );
        return { r: 4 + 0.8 * up - 0.8 * down };
    });
    const glowProps = useAnimatedProps(() => {
        if (still) return { r: 4, fillOpacity: 0 };
        const grow = Easing.out(Easing.cubic)(seg(t.value, 0, T.glowEnd));
        const rise = seg(t.value, 0, T.dotPeak);
        const fall = Easing.in(Easing.quad)(seg(t.value, T.dotPeak, T.glowEnd));
        return { r: 4 + 5 * grow, fillOpacity: 0.45 * rise * (1 - fall) };
    });

    return (
        <Animated.View
            pointerEvents="none"
            onLayout={onLayout}
            accessible
            role="img"
            accessibilityLabel="Messora"
            style={[
                StyleSheet.absoluteFill,
                styles.center,
                { backgroundColor: background },
                overlayStyle,
            ]}
        >
            <Animated.View style={[styles.mark, markStyle]}>
                <Animated.View style={[StyleSheet.absoluteFill, bubbleStyle]}>
                    <Svg
                        width={SPLASH_SIZE}
                        height={SPLASH_SIZE}
                        viewBox="0 0 64 64"
                    >
                        <Path d={BUBBLE} fill={bubbleColor} />
                    </Svg>
                </Animated.View>
                <Svg
                    width={SPLASH_SIZE}
                    height={SPLASH_SIZE}
                    viewBox="0 0 64 64"
                    style={StyleSheet.absoluteFill}
                >
                    <AnimatedCircle
                        cx={47}
                        cy={17}
                        fill={brand.mint}
                        animatedProps={glowProps}
                    />
                    <AnimatedPath
                        d={M1}
                        fill="none"
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray={[L1, L1 + 1]}
                        animatedProps={m1Props}
                    />
                    <AnimatedPath
                        d={M2}
                        fill="none"
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray={[L2, L2 + 1]}
                        animatedProps={m2Props}
                    />
                    <AnimatedPath
                        d={M3}
                        fill="none"
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray={[L3, L3 + 1]}
                        animatedProps={m3Props}
                    />
                    <AnimatedCircle
                        cx={47}
                        cy={17}
                        fill={brand.mint}
                        animatedProps={dotProps}
                    />
                </Svg>
            </Animated.View>
        </Animated.View>
    );
}

/**
 * Which mode a launch gets. Call once at start-up, before the first render.
 * `lastShownAt` is the time the splash last played (keep it in memory or
 * AsyncStorage); `fromLink` is true when the app opened from a push or link.
 */
export function chooseSplashMode({
    lastShownAt,
    fromLink,
    now = Date.now(),
}: {
    lastShownAt: number | null;
    fromLink: boolean;
    now?: number;
}): SplashMode {
    if (fromLink) return 'short';
    if (lastShownAt !== null && now - lastShownAt < 10 * 60 * 1000)
        return 'short';
    return 'full';
}

const styles = StyleSheet.create({
    center: { alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
    mark: { width: SPLASH_SIZE, height: SPLASH_SIZE },
});
