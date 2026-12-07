import { Puzzle } from 'lucide-react-native';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '@/design/theme';

/** An extension's icon (its own SVG), or a generic one. */
export function ExtensionIcon({
    svg,
    size = 40,
}: {
    svg: string | null | undefined;
    size?: number;
}) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                width: size,
                height: size,
                borderRadius: size / 4,
                overflow: 'hidden',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surfaceSunken,
            }}
        >
            {svg ? (
                <SvgXml xml={svg} width={size} height={size} />
            ) : (
                <Puzzle color={colors.textMuted} size={size / 2} />
            )}
        </View>
    );
}
