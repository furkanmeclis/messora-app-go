import * as WebBrowser from 'expo-web-browser';
import { createContext, Fragment, useContext, useMemo } from 'react';
import {
    Linking,
    Platform,
    ScrollView,
    Text as RNText,
    View,
    type TextProps,
} from 'react-native';

import { useTheme } from '@/design/theme';
import { MAX_FONT_SCALE, systemType } from '../kit/type';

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
                    case 'strike':
                        return (
                            <RNText
                                key={i}
                                style={{ textDecorationLine: 'line-through' }}
                            >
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

const length = (nodes: Inline[]): number =>
    nodes.reduce(
        (n, x) => n + ('children' in x ? length(x.children) : x.text.length),
        0,
    );

/** A table scrolled sideways, each column as wide as its words need. */
function Table({ rows }: { rows: Inline[][][] }) {
    const { colors, spacing, radius } = useTheme();
    const widths = rows[0]!.map((_, c) =>
        Math.min(
            220,
            Math.max(64, ...rows.map((r) => length(r[c] ?? []) * 8 + 24)),
        ),
    );
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: radius.md,
                alignSelf: 'flex-start',
                maxWidth: '100%',
            }}
        >
            <View>
                {rows.map((row, r) => (
                    <View
                        key={r}
                        accessible
                        style={{
                            flexDirection: 'row',
                            borderTopWidth: r ? 1 : 0,
                            borderTopColor: colors.border,
                            backgroundColor: r
                                ? colors.surface
                                : colors.surfaceSunken,
                        }}
                    >
                        {widths.map((width, c) => (
                            <RNText
                                key={c}
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    {
                                        width,
                                        padding: spacing.sm,
                                        color: colors.text,
                                        fontWeight: r ? '400' : '600',
                                    },
                                ]}
                            >
                                <Inlines nodes={row[c] ?? []} />
                            </RNText>
                        ))}
                    </View>
                ))}
            </View>
        </ScrollView>
    );
}

/**
 * Renders Markdown in the system type scale.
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
                                <Text
                                    key={i}
                                    role="heading"
                                    strong
                                    style={
                                        b.level === 1
                                            ? { fontSize: 20, lineHeight: 26 }
                                            : undefined
                                    }
                                >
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
                                                marginLeft:
                                                    b.marks[j]!.depth *
                                                    spacing.lg,
                                            }}
                                        >
                                            <Text muted>
                                                {b.ordered
                                                    ? `${b.marks[j]!.number}.`
                                                    : b.marks[j]!.depth
                                                      ? '◦'
                                                      : '•'}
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
                        case 'rule':
                            return (
                                <View
                                    key={i}
                                    style={{
                                        height: 1,
                                        backgroundColor: colors.border,
                                    }}
                                />
                            );
                        case 'table':
                            return <Table key={i} rows={b.rows} />;
                    }
                })}
            </View>
        </Ink.Provider>
    );
}
