import { Image } from 'expo-image';
import { View } from 'react-native';

import { HUES, softColors } from '@/design/color';
import { useTheme } from '@/design/theme';

import { Text } from './text';

/** Up to two initials ("Ayşe Yılmaz" → "AY", "acme" → "A"). */
export function initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] ?? '';
    const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
    return (first + last).toLocaleUpperCase('tr');
}

// White initials keep at least 4.5:1 on these (the widgets use them solid).
// The panel has the same colours in the same order (ui/avatar.tsx there).
const FILLS = [
    HUES.indigo,
    HUES.teal,
    HUES.pink,
    HUES.orange,
    HUES.blue,
    HUES.violet,
];

/** A stable colour per name, so a person keeps their colour everywhere. */
export function avatarColor(name: string): string {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
    return FILLS[h % FILLS.length]!;
}

/** A person: their photo, or their initials on a soft fill of their colour. */
export function Avatar({
    name,
    uri,
    size = 40,
}: {
    name: string;
    uri?: string | null;
    size?: number;
}) {
    const { radius, scheme } = useTheme();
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
    const soft = softColors(avatarColor(name), scheme);
    return (
        <View
            accessibilityLabel={name}
            role="img"
            style={[
                shape,
                {
                    backgroundColor: soft.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                },
            ]}
        >
            <Text
                variant="bodyStrong"
                maxFontSizeMultiplier={1}
                style={{
                    color: soft.fg,
                    fontSize: size * 0.38,
                    lineHeight: size * 0.5,
                }}
            >
                {initials(name)}
            </Text>
        </View>
    );
}
