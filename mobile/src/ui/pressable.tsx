import {
    Pressable,
    type PressableProps,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/design/motion';
import { motion } from '@/design/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style'> & {
    style?: StyleProp<ViewStyle>;
    /** Scale while pressed; 1 disables the effect. */
    pressedScale?: number;
};

/**
 * Pressable with a short scale-down while pressed. With reduced motion on
 * it dims instead of moving.
 */
export function PressableScale({
    pressedScale = 0.97,
    style,
    onPressIn,
    onPressOut,
    ...rest
}: PressableScaleProps) {
    const reduced = useReducedMotion();
    const pressed = useSharedValue(0);
    const animated = useAnimatedStyle(() =>
        reduced
            ? { opacity: 1 - pressed.value * 0.25 }
            : {
                  transform: [
                      { scale: 1 - pressed.value * (1 - pressedScale) },
                  ],
              },
    );
    return (
        <AnimatedPressable
            {...rest}
            onPressIn={(e) => {
                pressed.value = withTiming(1, { duration: motion.fast });
                onPressIn?.(e);
            }}
            onPressOut={(e) => {
                pressed.value = withTiming(0, { duration: motion.normal });
                onPressOut?.(e);
            }}
            style={[style, animated]}
        />
    );
}
