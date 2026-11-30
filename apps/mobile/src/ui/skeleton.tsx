import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';

/** A placeholder block that pulses while content loads (still with reduced motion). */
export function Skeleton({
    width = '100%',
    height = 14,
    round = false,
}: {
    width?: DimensionValue;
    height?: number;
    round?: boolean;
}) {
    const { colors, radius } = useTheme();
    const reduced = useReducedMotion();
    const pulse = useSharedValue(1);
    useEffect(() => {
        if (reduced) return;
        pulse.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
    }, [reduced, pulse]);
    const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
    return (
        <Animated.View
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[
                {
                    width,
                    height,
                    borderRadius: round ? radius.full : radius.sm,
                    backgroundColor: colors.skeleton,
                },
                style,
            ]}
        />
    );
}

/** A list row's worth of skeletons. */
export function SkeletonRow() {
    const { spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
            }}
        >
            <Skeleton width={40} height={40} round />
            <View style={{ flex: 1, gap: spacing.sm }}>
                <Skeleton width="60%" />
                <Skeleton width="85%" height={10} />
            </View>
        </View>
    );
}
