import {
    Linking,
    Platform,
    Text as RNText,
    type TextStyle,
} from 'react-native';

import { useTheme } from '@/design/theme';
import type { Palette } from '@/design/tokens';
import { Text } from '@/ui/text';

import { findRanges } from '@/features/templates/search';

import { marked } from './highlight';
import {
    parseWhatsApp,
    plainWhatsApp,
    safeHref,
    type WaNode,
} from './wa-format';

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
    words,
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
    /** The words of a search (`searchWords`), marked where they occur. */
    words?: readonly string[];
}) {
    const { colors, fonts } = useFonts();
    const { scheme } = useTheme();
    // Positions in the text without its formatting marks: a match may run
    // across a bold part. `render` walks the same text from its start.
    const plain = words?.length ? plainWhatsApp(text) : '';
    const ranges = plain ? findRanges(plain, words!) : [];
    const leaf = (at: { i: number }, s: string, key: string) => {
        const from = at.i;
        at.i += s.length;
        return ranges.length
            ? marked(plain, ranges, scheme, key, from, at.i)
            : s;
    };
    const bold = system
        ? ({ fontWeight: '700' } as const)
        : { fontFamily: fonts.bold };
    const render = (
        nodes: WaNode[],
        path: string,
        at: { i: number },
    ): React.ReactNode[] =>
        nodes.map((n, i) => {
            const key = `${path}.${i}`;
            switch (n.kind) {
                case 'text':
                    return leaf(at, n.text, key);
                case 'bold':
                    return (
                        <RNText key={key} style={bold}>
                            {render(n.children, key, at)}
                        </RNText>
                    );
                case 'italic':
                    return (
                        <RNText key={key} style={{ fontStyle: 'italic' }}>
                            {render(n.children, key, at)}
                        </RNText>
                    );
                case 'strike':
                    return (
                        <RNText
                            key={key}
                            style={{ textDecorationLine: 'line-through' }}
                        >
                            {render(n.children, key, at)}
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
                            {leaf(at, n.text, key)}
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
                            {leaf(at, n.text, key)}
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
            {render(parseWhatsApp(text), 'n', { i: 0 })}
            {trailing}
        </Text>
    );
}

function useFonts() {
    const { colors } = useTheme();
    return { colors, fonts: { bold: 'Inter_700Bold' } };
}
