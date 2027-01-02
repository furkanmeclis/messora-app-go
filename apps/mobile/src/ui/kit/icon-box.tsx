import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { HUES, softColors, type Hue } from '@/design/color';
import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';

/**
 * What a colour says, the same on every screen: `success` is good, `warning`
 * waits for somebody, `danger` is a problem or takes something away,
 * `primary` is an action, `neutral` is over or off, `ai` is Ora.
 */
export type IconTone =
    'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'ai';

export const SOFT_TONES: Record<
    IconTone,
    { bg: keyof Palette; fg: keyof Palette }
> = {
    primary: { bg: 'primarySoft', fg: 'onPrimarySoft' },
    success: { bg: 'successSoft', fg: 'onSuccessSoft' },
    warning: { bg: 'warningSoft', fg: 'onWarningSoft' },
    danger: { bg: 'dangerSoft', fg: 'onDangerSoft' },
    neutral: { bg: 'surfaceSunken', fg: 'textMuted' },
    ai: { bg: 'ai', fg: 'onAi' },
};

/**
 * The tinted square an icon stands in: 46 in a sheet's header, 34 in a row.
 * `tone` carries a meaning; `hue` (or a record's own `color`) only tells
 * things apart. Hidden from screen readers: the words beside it, or the
 * `label` given here, say the same.
 */
export function IconBox({
    icon: Icon,
    tone = 'primary',
    hue,
    color,
    size = 34,
    label,
    testID,
}: {
    icon: LucideIcon;
    tone?: IconTone;
    /** In place of `tone`, for topics without a good or bad. */
    hue?: Hue;
    /** In place of `tone`: a colour a person picked (hex). */
    color?: string;
    size?: number;
    /** Only where no words beside the box say what it means. */
    label?: string;
    testID?: string;
}) {
    const { colors, scheme } = useTheme();
    const own = color ?? (hue ? HUES[hue] : undefined);
    const c = own
        ? softColors(own, scheme)
        : {
              bg: colors[SOFT_TONES[tone].bg],
              fg: colors[SOFT_TONES[tone].fg],
          };
    return (
        <View
            testID={testID}
            accessible={Boolean(label)}
            role={label ? 'img' : undefined}
            accessibilityLabel={label}
            style={{
                width: size,
                height: size,
                flexShrink: 0,
                borderRadius: Math.round(size * 0.3),
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.bg,
            }}
        >
            <Icon color={c.fg} size={Math.round(size / 2)} />
        </View>
    );
}
