import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';

/**
 * The chat's background: Messora's own faint doodles (a speech bubble, a
 * tick, a spark, a paper plane and dots) tiled over a soft colour. Drawn
 * once as an SVG pattern, so it costs nothing while scrolling.
 */
export const Wallpaper = memo(function Wallpaper({
    color,
    ink,
}: {
    color: string;
    ink: string;
}) {
    return (
        <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: color }]}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
        >
            <Svg width="100%" height="100%">
                <Defs>
                    <Pattern
                        id="messora-doodles"
                        width={132}
                        height={132}
                        patternUnits="userSpaceOnUse"
                    >
                        <G
                            stroke={ink}
                            strokeWidth={1.6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                        >
                            {/* A speech bubble with a tail. */}
                            <Path d="M14 18h26a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H26l-7 6v-6h-5a6 6 0 0 1-6-6V24a6 6 0 0 1 6-6z" />
                            {/* Two ticks. */}
                            <Path d="M78 30l5 5 10-11M86 35l3 3 10-11" />
                            {/* A spark. */}
                            <Path d="M108 74v10M103 79h10M104.5 75.5l7 7M111.5 75.5l-7 7" />
                            {/* A paper plane. */}
                            <Path d="M24 92l30-11-11 30-5-13-14-6zM38 98l16-17" />
                            {/* A clock. */}
                            <Circle cx={86} cy={108} r={9} />
                            <Path d="M86 103v5l3 3" />
                        </G>
                        <G fill={ink}>
                            <Circle cx={64} cy={62} r={2} />
                            <Circle cx={120} cy={22} r={1.6} />
                            <Circle cx={8} cy={70} r={1.6} />
                            <Circle cx={60} cy={124} r={1.6} />
                        </G>
                    </Pattern>
                </Defs>
                <Rect
                    x={0}
                    y={0}
                    width="100%"
                    height="100%"
                    fill="url(#messora-doodles)"
                />
            </Svg>
        </View>
    );
});
