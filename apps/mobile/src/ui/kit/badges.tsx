import type { LucideIcon } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';

import { SOFT_TONES, type IconTone } from './icon-box';
import { systemType } from './type';

export type PillTone = IconTone;

/**
 * A short status in a capsule (a campaign's or ticket's status, a role),
 * beside a cell's title or in a header: an icon and one or two words on a
 * soft fill. Every tone pairs a fill with its "on" colour from the palette,
 * so it keeps 4.5:1 in both themes.
 */
export function Pill({
    label,
    icon: Icon,
    tone = 'neutral',
    testID,
}: {
    label: string;
    icon?: LucideIcon;
    tone?: PillTone;
    testID?: string;
}) {
    const { colors } = useTheme();
    const c = SOFT_TONES[tone];
    return (
        <View
            testID={testID}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: colors[c.bg],
                borderRadius: 999,
                paddingLeft: Icon ? 7 : 9,
                paddingRight: 9,
                minHeight: 24,
                alignSelf: 'flex-start',
                maxWidth: '100%',
            }}
        >
            {Icon ? <Icon color={colors[c.fg]} size={13} /> : null}
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={[
                    systemType.caption,
                    {
                        color: colors[c.fg],
                        fontWeight: '600',
                        flexShrink: 1,
                    },
                ]}
            >
                {label}
            </Text>
        </View>
    );
}
