import { Bot, ShieldAlert } from 'lucide-react-native';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';

import { BRANDS } from './brands';

/** The display name of a client: its brand's, else its own. */
export const appName = (brand: string | null | undefined, name: string) =>
    (brand && BRANDS[brand]?.name) || name;

/** An AI app's mark on its colour; a plain icon for an unknown app. */
export function BrandLogo({
    brand,
    warn,
    size = 36,
}: {
    brand?: string | null;
    /** An app Messora could not verify. */
    warn?: boolean;
    size?: number;
}) {
    const { colors } = useTheme();
    const b = brand ? BRANDS[brand] : undefined;
    const Icon = warn ? ShieldAlert : Bot;
    return (
        <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
                width: size,
                height: size,
                borderRadius: size * 0.28,
                alignItems: 'center',
                justifyContent: 'center',
                // Dark marks stay visible on a dark surface.
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: b
                    ? b.color
                    : warn
                      ? colors.warningSoft
                      : colors.surfaceSunken,
            }}
        >
            {b ? (
                <Svg
                    width={size * 0.56}
                    height={size * 0.56}
                    viewBox="0 0 24 24"
                >
                    <Path d={b.mark} fill="#ffffff" />
                </Svg>
            ) : (
                <Icon
                    size={size * 0.52}
                    color={warn ? colors.onWarningSoft : colors.textMuted}
                />
            )}
        </View>
    );
}
