import {
    Linking,
    Platform,
    Text as RNText,
    type TextStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { Text } from '@/ui/text';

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
    system = false,
    linkColor,
    codeBackground,
    trailing,
}: {
    text: string;
    color?: keyof Palette;
    style?: TextStyle;
    selectable?: boolean;
    numberOfLines?: number;
    /** The system font (chat bubbles) instead of Inter. */
    system?: boolean;
    linkColor?: string;
    codeBackground?: string;
    /** Inline content after the text (the bubble's time spacer). */
    trailing?: React.ReactNode;
}) {
    const { colors, fonts } = useFonts();
    const bold = system
        ? ({ fontWeight: '700' } as const)
        : { fontFamily: fonts.bold };
    const render = (nodes: WaNode[], path: string): React.ReactNode[] =>
        nodes.map((n, i) => {
            const key = `${path}.${i}`;
            switch (n.kind) {
                case 'text':
                    return n.text;
                case 'bold':
                    return (
                        <RNText key={key} style={bold}>
                            {render(n.children, key)}
                        </RNText>
                    );
                case 'italic':
                    return (
                        <RNText key={key} style={{ fontStyle: 'italic' }}>
                            {render(n.children, key)}
                        </RNText>
                    );
                case 'strike':
                    return (
                        <RNText
                            key={key}
                            style={{ textDecorationLine: 'line-through' }}
                        >
                            {render(n.children, key)}
                        </RNText>
                    );
                case 'mono':
                case 'code':
                    return (
                        <RNText
                            key={key}
                            style={{
                                fontFamily:
                                    Platform.OS === 'ios'
                                        ? 'Menlo'
                                        : 'monospace',
                                backgroundColor:
                                    codeBackground ?? colors.surfaceSunken,
                            }}
                        >
                            {n.text}
                        </RNText>
                    );
                case 'link': {
                    const href = safeHref(n.href);
                    return (
                        <RNText
                            key={key}
                            role="link"
                            style={{
                                color: linkColor ?? colors.primary,
                                textDecorationLine: 'underline',
                            }}
                            onPress={
                                href
                                    ? () => void Linking.openURL(href)
                                    : undefined
                            }
                        >
                            {n.text}
                        </RNText>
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
            {trailing}
        </Text>
    );
}

function useFonts() {
    const { colors } = useTheme();
    return { colors, fonts: { bold: 'Inter_700Bold' } };
}
