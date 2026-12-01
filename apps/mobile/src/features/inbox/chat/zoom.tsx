import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

/**
 * A full-screen photo: pinch to zoom (up to 4×), drag when zoomed,
 * double tap to zoom in or back out, and a downward fling at 1× closes
 * it (as in WhatsApp's viewer).
 */
export function ZoomableImage({
    source,
    label,
    onDismiss,
}: {
    source: ImageSource;
    label: string;
    onDismiss: () => void;
}) {
    const { width, height } = useWindowDimensions();
    const scale = useSharedValue(1);
    const saved = useSharedValue(1);
    const x = useSharedValue(0);
    const y = useSharedValue(0);
    const sx = useSharedValue(0);
    const sy = useSharedValue(0);

    const limit = (size: number, s: number) => {
        'worklet';
        return Math.max(0, (size * s - size) / 2);
    };
    const clamp = (v: number, max: number) => {
        'worklet';
        return Math.min(max, Math.max(-max, v));
    };

    const pinch = Gesture.Pinch()
        .onUpdate((e) => {
            scale.value = Math.min(6, Math.max(0.8, saved.value * e.scale));
        })
        .onEnd(() => {
            const s = Math.min(4, Math.max(1, scale.value));
            scale.value = withTiming(s);
            saved.value = s;
            x.value = withTiming(clamp(x.value, limit(width, s)));
            y.value = withTiming(clamp(y.value, limit(height, s)));
            sx.value = x.value;
            sy.value = y.value;
        });

    const pan = Gesture.Pan()
        .averageTouches(true)
        .onUpdate((e) => {
            if (saved.value > 1) {
                x.value = clamp(
                    sx.value + e.translationX,
                    limit(width, saved.value),
                );
                y.value = clamp(
                    sy.value + e.translationY,
                    limit(height, saved.value),
                );
            } else {
                y.value = Math.max(0, e.translationY);
            }
        })
        .onEnd((e) => {
            if (saved.value <= 1) {
                if (e.translationY > 120 || e.velocityY > 900) {
                    onDismiss();
                    return;
                }
                y.value = withTiming(0);
                return;
            }
            sx.value = x.value;
            sy.value = y.value;
        })
        .runOnJS(true);

    const doubleTap = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd(() => {
            const next = saved.value > 1 ? 1 : 2.5;
            scale.value = withTiming(next);
            saved.value = next;
            x.value = withTiming(0);
            y.value = withTiming(0);
            sx.value = 0;
            sy.value = 0;
        });

    const style = useAnimatedStyle(() => ({
        transform: [
            { translateX: x.value },
            { translateY: y.value },
            { scale: scale.value },
        ],
    }));

    return (
        <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
            <Animated.View style={[StyleSheet.absoluteFill, style]}>
                <Image
                    source={source}
                    style={StyleSheet.absoluteFill}
                    contentFit="contain"
                    cachePolicy="disk"
                    accessibilityLabel={label}
                />
            </Animated.View>
        </GestureDetector>
    );
}
