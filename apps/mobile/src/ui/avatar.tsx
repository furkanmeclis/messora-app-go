import { Image } from 'expo-image';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';

import { Text } from './text';

/** Up to two initials ("Ayşe Yılmaz" → "AY", "acme" → "A"). */
export function initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] ?? '';
    const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
    return (first + last).toLocaleUpperCase('tr');
}

// Fills chosen so white initials keep ≥ 4.5:1 contrast.
const FILLS = [
    '#4B4AD6',
    '#0F766E',
    '#B4235A',
    '#9A3412',
    '#1D4ED8',
    '#6D28D9',
];

/** A stable colour per name, so a person keeps their colour everywhere. */
export function avatarColor(name: string): string {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
    return FILLS[h % FILLS.length]!;
}

export function Avatar({
    name,
    uri,
    size = 40,
}: {
    name: string;
    uri?: string | null;
    size?: number;
}) {
    const { radius } = useTheme();
    const shape = { width: size, height: size, borderRadius: radius.full };
    if (uri)
        return (
            <Image
                source={{ uri }}
                style={shape}
                accessibilityLabel={name}
                contentFit="cover"
                transition={150}
            />
        );
    return (
        <View
            accessibilityLabel={name}
            role="img"
            style={[
                shape,
                {
                    backgroundColor: avatarColor(name),
                    alignItems: 'center',
                    justifyContent: 'center',
                },
            ]}
        >
            <Text
                variant="bodyStrong"
                maxFontSizeMultiplier={1}
                style={{
                    color: '#FFFFFF',
                    fontSize: size * 0.38,
                    lineHeight: size * 0.5,
                }}
            >
                {initials(name)}
            </Text>
        </View>
    );
}
