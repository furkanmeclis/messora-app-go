import { Text } from 'react-native';

import { useTheme } from '@/design/theme';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

/** Status capsules and notes come from the kit. */
export { Notice as Note, Pill, type PillTone } from '@/ui/kit';

/** Plain text in the system type scale (for GroupBox contents). */
export function Line({
    children,
    role = 'body',
    muted,
    color,
    numberOfLines,
    selectable,
    maxScale = MAX_FONT_SCALE,
    testID,
}: {
    children: React.ReactNode;
    /** Dynamic type cap (1 for fixed-size drawings). */
    maxScale?: number;
    role?: keyof typeof systemType;
    muted?: boolean;
    color?: string;
    numberOfLines?: number;
    selectable?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Text
            testID={testID}
            numberOfLines={numberOfLines}
            selectable={selectable}
            maxFontSizeMultiplier={maxScale}
            style={[
                systemType[role],
                { color: color ?? (muted ? colors.textMuted : colors.text) },
            ]}
        >
            {children}
        </Text>
    );
}
