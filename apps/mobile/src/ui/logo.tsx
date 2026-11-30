import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { brand } from '@/design/tokens';

import { Text } from './text';

/**
 * The Messora mark (concept A, "m in a speech bubble"), as in
 * apps/web/src/components/messora-logo.tsx: indigo bubble, white arches,
 * mint dot for the AI. Dark surfaces use the brighter indigo.
 */
export function MessoraMark({
    size = 32,
    title,
}: {
    size?: number;
    title?: string;
}) {
    const { scheme } = useTheme();
    return (
        <Svg
            width={size}
            height={size}
            viewBox="0 0 64 64"
            accessibilityLabel={title}
            accessible={Boolean(title)}
        >
            <Path
                d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z"
                fill={scheme === 'dark' ? brand.indigoBright : brand.indigo}
            />
            <Path
                d="M19 39V24a5 5 0 0 1 10 0v15M29 24a5 5 0 0 1 10 0v15M39 24a5 5 0 0 1 6-4.9"
                fill="none"
                stroke="#fff"
                strokeWidth={4.5}
                strokeLinecap="round"
            />
            <Circle cx={47} cy={17} r={4} fill={brand.mint} />
        </Svg>
    );
}

/** Mark and "messora" wordmark side by side. */
export function MessoraLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
    const mark = size === 'lg' ? 44 : size === 'sm' ? 28 : 32;
    const font = size === 'lg' ? 30 : size === 'sm' ? 18 : 22;
    return (
        <View
            accessible
            accessibilityLabel="Messora"
            role="img"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
        >
            <MessoraMark size={mark} />
            <Text
                variant="display"
                maxFontSizeMultiplier={1.2}
                style={{
                    fontSize: font,
                    lineHeight: font * 1.1,
                    letterSpacing: -font * 0.03,
                }}
            >
                messora
            </Text>
        </View>
    );
}
