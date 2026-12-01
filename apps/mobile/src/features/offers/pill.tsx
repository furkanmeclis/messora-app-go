import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { systemType } from '@/ui/kit';

export type PillTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

/** A short status label in a soft capsule (list accessories, headers). */
export function Pill({
    label,
    tone = 'neutral',
}: {
    label: string;
    tone?: PillTone;
}) {
    const { colors } = useTheme();
    const map: Record<PillTone, { bg: string; fg: string }> = {
        neutral: { bg: colors.surfaceSunken, fg: colors.textMuted },
        primary: { bg: colors.primarySoft, fg: colors.onPrimarySoft },
        success: { bg: colors.success, fg: colors.onSuccess },
        warning: { bg: colors.warning, fg: colors.onWarning },
        danger: { bg: colors.danger, fg: colors.onDanger },
    };
    const c = map[tone];
    return (
        <View
            style={{
                alignSelf: 'flex-start',
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 10,
                backgroundColor: c.bg,
            }}
        >
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                style={[systemType.caption, { color: c.fg, fontWeight: '600' }]}
            >
                {label}
            </Text>
        </View>
    );
}
