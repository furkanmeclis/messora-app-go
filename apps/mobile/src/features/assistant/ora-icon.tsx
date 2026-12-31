import type { LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    cancelAnimation,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { useReducedMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';

import type { OraState } from './ora-state';

// The owner's approved drawings (issue #285): shapes, proportions and
// colours stay as they are, the same as the panel's
// (apps/web/src/components/ora/ora-icon.tsx).
const FIRST = 'M19.518 9.264A8 8 0 0 1 8.849 19.353';
const SECOND = 'M4.482 14.736A8 8 0 0 1 15.151 4.647';

const GREEN = '#2DD4A7';
const AMBER = '#F5A524';
const RED = '#DC3E42';

/** Ora's logo in one colour, wherever a lucide icon goes. */
function Mono({
    color = 'black',
    size = 24,
}: {
    color?: string;
    size?: number | string;
}) {
    return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
            <G strokeWidth={3.2} strokeLinecap="round">
                <Path d={FIRST} stroke={color} />
                <Path d={SECOND} stroke={color} />
            </G>
            <Circle cx={12} cy={12} r={2.5} fill={color} />
        </Svg>
    );
}
export const OraMono = Mono as unknown as LucideIcon;

type Motion = 'turn' | 'breathe' | 'wave';
const PERIOD: Record<Motion, number> = {
    turn: 2400,
    // There and back.
    breathe: 800,
    wave: 2000,
};

/** A layer that turns, grows or spreads around the drawing's middle. */
function Layer({
    size,
    motion,
    children,
}: {
    size: number;
    motion?: Motion;
    children: ReactNode;
}) {
    const v = useSharedValue(0);
    useEffect(() => {
        if (!motion) return;
        v.value = 0;
        v.value = withRepeat(
            withTiming(1, {
                duration: PERIOD[motion],
                easing:
                    motion === 'turn'
                        ? Easing.linear
                        : motion === 'wave'
                          ? Easing.out(Easing.ease)
                          : Easing.inOut(Easing.ease),
            }),
            -1,
            motion === 'breathe',
        );
        return () => cancelAnimation(v);
    }, [motion, v]);
    const style = useAnimatedStyle(() => {
        if (motion === 'turn')
            return { transform: [{ rotate: `${v.value * 360}deg` }] };
        if (motion === 'breathe')
            return { transform: [{ scale: 1 + v.value * 0.1 }] };
        if (motion === 'wave')
            return {
                opacity: 1 - v.value,
                transform: [{ scale: 1 + v.value }],
            };
        return {};
    });
    return (
        <Animated.View style={[StyleSheet.absoluteFill, style]}>
            <Svg
                width={size}
                height={size}
                viewBox="0 0 24 24"
                fill="none"
                style={{ overflow: 'visible' }}
            >
                {children}
            </Svg>
        </Animated.View>
    );
}

function Mark({ fill, children }: { fill: string; children: ReactNode }) {
    return (
        <G transform="translate(12 12) scale(.76) translate(-12 -12)">
            <Circle cx={12} cy={12} r={4.5} fill={fill} />
            {children}
        </G>
    );
}

function Centre({ state, grey }: { state: OraState; grey: string }) {
    switch (state) {
        case 'question':
            return (
                <Mark fill={AMBER}>
                    <Path
                        d="M10.5 10.7a1.55 1.55 0 1 1 2.2 1.4c-.5.25-.7.5-.7 1"
                        stroke="#3A2400"
                        strokeWidth={1.25}
                        strokeLinecap="round"
                    />
                    <Circle cx={12} cy={14.7} r={0.78} fill="#3A2400" />
                </Mark>
            );
        case 'approval':
            return (
                <Mark fill={AMBER}>
                    <Path
                        d="M12 9.5v3"
                        stroke="#3A2400"
                        strokeWidth={1.45}
                        strokeLinecap="round"
                    />
                    <Circle cx={12} cy={14.5} r={0.86} fill="#3A2400" />
                </Mark>
            );
        case 'done':
            return (
                <Mark fill={GREEN}>
                    <Path
                        d="M10 12.1l1.4 1.4 2.7-2.9"
                        stroke="#053B2D"
                        strokeWidth={1.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </Mark>
            );
        case 'problem':
            return (
                <Mark fill={RED}>
                    <Path
                        d="M10.5 10.5l3 3M13.5 10.5l-3 3"
                        stroke="#FFFFFF"
                        strokeWidth={1.4}
                        strokeLinecap="round"
                    />
                </Mark>
            );
        case 'off':
            return (
                <Circle cx={12} cy={12} r={2} stroke={grey} strokeWidth={1.2} />
            );
        default:
            return (
                <Circle
                    cx={12}
                    cy={12}
                    r={2.4}
                    fill={state === 'idle' ? grey : GREEN}
                />
            );
    }
}

/**
 * Ora's live icon: one of eight states, never under 16 points. The words
 * of a state (assistant.state.*) stand beside it. With reduced motion
 * nothing moves and the ring of "news" is not there.
 */
export function OraLive({ state, size }: { state: OraState; size: number }) {
    const { scheme } = useTheme();
    const still = useReducedMotion();
    const dark = scheme === 'dark';
    return (
        <View
            testID={`ora-${state}`}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ width: size, height: size }}
        >
            <Layer
                size={size}
                motion={state === 'working' && !still ? 'turn' : undefined}
            >
                <G
                    strokeWidth={3.2}
                    strokeLinecap="round"
                    opacity={state === 'off' ? 0.4 : 1}
                >
                    <Path d={FIRST} stroke={dark ? '#7C8AF7' : '#3B4CCA'} />
                    <Path d={SECOND} stroke={dark ? '#4C5BD6' : '#8E9AF0'} />
                </G>
            </Layer>
            {state === 'news' && !still ? (
                <Layer size={size} motion="wave">
                    <Circle
                        cx={12}
                        cy={12}
                        r={2.4}
                        stroke={GREEN}
                        strokeWidth={0.9}
                    />
                </Layer>
            ) : null}
            <Layer
                size={size}
                motion={state === 'question' && !still ? 'breathe' : undefined}
            >
                <Centre state={state} grey={dark ? '#8A909C' : '#9AA0AB'} />
            </Layer>
        </View>
    );
}
