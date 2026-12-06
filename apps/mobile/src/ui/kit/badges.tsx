import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';

import { systemType } from './type';

export type PillTone =
    'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'ai';

const tones: Record<PillTone, { bg: keyof Palette; fg: keyof Palette }> = {
    neutral: { bg: 'surfaceSunken', fg: 'textMuted' },
    primary: { bg: 'primarySoft', fg: 'onPrimarySoft' },
    success: { bg: 'success', fg: 'onSuccess' },
    warning: { bg: 'warning', fg: 'onWarning' },
    danger: { bg: 'danger', fg: 'onDanger' },
    ai: { bg: 'ai', fg: 'onAi' },
};

/**
 * A short status label in a capsule (a campaign's or ticket's status, a
 * role), beside a cell's title or in a header. Every tone pairs a fill
 * with its "on" colour from the palette, so it keeps 4.5:1 in both themes.
 */
export function Pill({
    label,
    tone = 'neutral',
    testID,
}: {
    label: string;
    tone?: PillTone;
    testID?: string;
}) {
    const { colors } = useTheme();
    const c = tones[tone];
    return (
        <View
            testID={testID}
            style={{
                backgroundColor: colors[c.bg],
                borderRadius: 999,
                paddingHorizontal: 8,
                minHeight: 20,
                justifyContent: 'center',
                alignSelf: 'flex-start',
            }}
        >
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={[
                    systemType.caption,
                    { color: colors[c.fg], fontWeight: '600' },
                ]}
            >
                {label}
            </Text>
        </View>
    );
}
