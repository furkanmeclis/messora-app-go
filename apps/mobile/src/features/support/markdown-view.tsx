import * as WebBrowser from 'expo-web-browser';
import { createContext, Fragment, useContext, useMemo } from 'react';
import {
    Linking,
    Platform,
    Text as RNText,
    View,
    type TextProps,
} from 'react-native';

import { useTheme } from '@/design/theme';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import { parseMarkdown, type Inline } from './markdown';

/** The text and link colours of the view (inside a bubble they differ). */
const Ink = createContext<{ text: string; muted: string; link: string }>({
    text: '#000',
    muted: '#555',
    link: '#00f',
});

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

function Text({
    muted,
    strong,
    style,
    ...rest
}: TextProps & { muted?: boolean; strong?: boolean }) {
    const ink = useContext(Ink);
    return (
        <RNText
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            {...rest}
            style={[
                strong ? systemType.bodyStrong : systemType.body,
                { color: muted ? ink.muted : ink.text },
                style,
            ]}
        />
    );
}

function Inlines({ nodes }: { nodes: Inline[] }) {
    const { colors } = useTheme();
    const ink = useContext(Ink);
    return (
        <>
            {nodes.map((n, i) => {
                switch (n.type) {
                    case 'text':
                        return <Fragment key={i}>{n.text}</Fragment>;
                    case 'bold':
                        return (
                            <RNText key={i} style={{ fontWeight: '700' }}>
                                <Inlines nodes={n.children} />
                            </RNText>
                        );
                    case 'italic':
                        return (
                            <RNText key={i} style={{ fontStyle: 'italic' }}>
                                <Inlines nodes={n.children} />
                            </RNText>
                        );
                    case 'code':
                        return (
                            <RNText
                                key={i}
                                style={{
                                    fontFamily: MONO,
                                    backgroundColor: colors.surfaceSunken,
                                    color: colors.text,
                                }}
                            >
                                {n.text}
                            </RNText>
                        );
                    case 'link':
                        return (
                            <RNText
                                key={i}
                                role="link"
                                style={{
                                    color: ink.link,
                                    textDecorationLine: 'underline',
                                }}
                                onPress={() =>
                                    n.href.startsWith('mailto:')
                                        ? void Linking.openURL(n.href)
                                        : void WebBrowser.openBrowserAsync(
                                              n.href,
                                          )
                                }
                            >
                                <Inlines nodes={n.children} />
                            </RNText>
                        );
                }
            })}
        </>
    );
}

/**
 * Renders a support message's Markdown in the system type scale.
 * `inverse` is for text on the brand colour (your own bubbles).
 */
export function MarkdownView({
    source,
    testID,
    inverse,
}: {
    source: string;
    testID?: string;
    inverse?: boolean;
}) {
    const { colors, spacing, radius } = useTheme();
    const blocks = useMemo(() => parseMarkdown(source), [source]);
    const ink = inverse
        ? {
              text: colors.onPrimary,
              muted: colors.onPrimary,
              link: colors.onPrimary,
          }
        : { text: colors.text, muted: colors.textMuted, link: colors.primary };
    return (
        <Ink.Provider value={ink}>
            <View testID={testID} style={{ gap: spacing.sm }}>
                {blocks.map((b, i) => {
                    switch (b.type) {
                        case 'heading':
                            return (
                                <Text key={i} role="heading" strong>
                                    <Inlines nodes={b.inlines} />
                                </Text>
                            );
                        case 'paragraph':
                            return (
                                <Text key={i} selectable>
                                    <Inlines nodes={b.inlines} />
                                </Text>
                            );
                        case 'list':
                            return (
                                <View
                                    key={i}
                                    role="list"
                                    style={{ gap: spacing.xxs }}
                                >
                                    {b.items.map((item, j) => (
                                        <View
                                            key={j}
                                            role="listitem"
                                            style={{
                                                flexDirection: 'row',
                                                gap: spacing.xs,
                                            }}
                                        >
                                            <Text muted>
                                                {b.ordered ? `${j + 1}.` : '•'}
                                            </Text>
                                            <Text
                                                style={{ flex: 1 }}
                                                selectable
                                            >
                                                <Inlines nodes={item} />
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            );
                        case 'quote':
                            return (
                                <View
                                    key={i}
                                    style={{
                                        borderLeftWidth: 3,
                                        borderLeftColor: inverse
                                            ? colors.onPrimary
                                            : colors.borderStrong,
                                        paddingLeft: spacing.sm,
                                    }}
                                >
                                    <Text muted selectable>
                                        <Inlines nodes={b.inlines} />
                                    </Text>
                                </View>
                            );
                        case 'code':
                            return (
                                <View
                                    key={i}
                                    style={{
                                        backgroundColor: colors.surfaceSunken,
                                        borderRadius: radius.md,
                                        padding: spacing.sm,
                                    }}
                                >
                                    <RNText
                                        selectable
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.footnote,
                                            {
                                                fontFamily: MONO,
                                                color: colors.text,
                                            },
                                        ]}
                                    >
                                        {b.text}
                                    </RNText>
                                </View>
                            );
                    }
                })}
            </View>
        </Ink.Provider>
    );
}
