import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHaptics } from '@/design/haptics';
import { useTheme } from '@/design/theme';
import { minTouchTarget } from '@/design/tokens';

import { PressableScale } from './pressable';
import { Text } from './text';

export type ListRowProps = {
    title: string;
    subtitle?: string;
    leading?: ReactNode;
    trailing?: ReactNode;
    onPress?: () => void;
    /** Show a chevron (navigates somewhere). */
    chevron?: boolean;
    selected?: boolean;
    accessibilityHint?: string;
    testID?: string;
};

export function ListRow({
    title,
    subtitle,
    leading,
    trailing,
    onPress,
    chevron,
    selected,
    accessibilityHint,
    testID,
}: ListRowProps) {
    const { colors, spacing, radius } = useTheme();
    const haptics = useHaptics();
    const content = (
        <>
            {leading ? <View>{leading}</View> : null}
            <View style={styles.text}>
                <Text variant="bodyStrong" numberOfLines={1}>
                    {title}
                </Text>
                {subtitle ? (
                    <Text variant="caption" color="textMuted" numberOfLines={2}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {trailing}
            {chevron ? (
                <ChevronRight color={colors.textMuted} size={18} />
            ) : null}
        </>
    );
    const rowStyle = [
        styles.row,
        {
            minHeight: minTouchTarget + 12,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm,
            gap: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: selected ? colors.primarySoft : 'transparent',
        },
    ];
    if (!onPress)
        return (
            <View testID={testID} style={rowStyle}>
                {content}
            </View>
        );
    return (
        <PressableScale
            testID={testID}
            pressedScale={0.99}
            role="button"
            accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
            accessibilityHint={accessibilityHint}
            accessibilityState={{ selected: Boolean(selected) }}
            onPress={() => {
                haptics.selection();
                onPress();
            }}
            style={rowStyle}
        >
            {content}
        </PressableScale>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    text: { flex: 1, gap: 2 },
});
