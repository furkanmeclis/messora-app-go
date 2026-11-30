import { Linking, type TextStyle } from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { Text } from '@/ui';

import { parseWhatsApp, safeHref, type WaNode } from './wa-format';

/**
 * WhatsApp-formatted text (*bold*, _italic_, ~strike~, ```mono```, links)
 * as nested Text, the way the panel renders it.
 */
export function WaText({
    text,
    color = 'text',
    style,
    selectable = true,
    numberOfLines,
}: {
    text: string;
    color?: keyof Palette;
    style?: TextStyle;
    selectable?: boolean;
    numberOfLines?: number;
}) {
    const { colors, fonts } = useFonts();
    const render = (nodes: WaNode[], path: string): React.ReactNode[] =>
        nodes.map((n, i) => {
            const key = `${path}.${i}`;
            switch (n.kind) {
                case 'text':
                    return n.text;
                case 'bold':
                    return (
                        <Text key={key} style={{ fontFamily: fonts.bold }}>
                            {render(n.children, key)}
                        </Text>
                    );
                case 'italic':
                    return (
                        <Text key={key} style={{ fontStyle: 'italic' }}>
                            {render(n.children, key)}
                        </Text>
                    );
                case 'strike':
                    return (
                        <Text
                            key={key}
                            style={{ textDecorationLine: 'line-through' }}
                        >
                            {render(n.children, key)}
                        </Text>
                    );
                case 'mono':
                case 'code':
                    return (
                        <Text
                            key={key}
                            style={{
                                fontFamily: 'monospace',
                                backgroundColor: colors.surfaceSunken,
                            }}
                        >
                            {n.text}
                        </Text>
                    );
                case 'link': {
                    const href = safeHref(n.href);
                    return (
                        <Text
                            key={key}
                            role="link"
                            style={{
                                color: colors.primary,
                                textDecorationLine: 'underline',
                            }}
                            onPress={
                                href
                                    ? () => void Linking.openURL(href)
                                    : undefined
                            }
                        >
                            {n.text}
                        </Text>
                    );
                }
            }
        });
    return (
        <Text
            color={color}
            selectable={selectable}
            numberOfLines={numberOfLines}
            style={style}
        >
            {render(parseWhatsApp(text), 'n')}
        </Text>
    );
}

function useFonts() {
    const { colors } = useTheme();
    return { colors, fonts: { bold: 'Inter_700Bold' } };
}
