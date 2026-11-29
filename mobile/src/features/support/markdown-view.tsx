import * as WebBrowser from 'expo-web-browser';
import { Fragment, useMemo } from 'react';
import { Linking, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { Text } from '@/ui';

import { parseMarkdown, type Inline } from './markdown';

function Inlines({ nodes }: { nodes: Inline[] }) {
    const { colors } = useTheme();
    return (
        <>
            {nodes.map((n, i) => {
                switch (n.type) {
                    case 'text':
                        return <Fragment key={i}>{n.text}</Fragment>;
                    case 'bold':
                        return (
                            <Text
                                key={i}
                                style={{ fontFamily: 'Inter_700Bold' }}
                            >
                                <Inlines nodes={n.children} />
                            </Text>
                        );
                    case 'italic':
                        return (
                            <Text key={i} style={{ fontStyle: 'italic' }}>
                                <Inlines nodes={n.children} />
                            </Text>
                        );
                    case 'code':
                        return (
                            <Text
                                key={i}
                                style={{
                                    fontFamily: 'monospace',
                                    backgroundColor: colors.surfaceSunken,
                                }}
                            >
                                {n.text}
                            </Text>
                        );
                    case 'link':
                        return (
                            <Text
                                key={i}
                                role="link"
                                color="primary"
                                style={{ textDecorationLine: 'underline' }}
                                onPress={() =>
                                    n.href.startsWith('mailto:')
                                        ? void Linking.openURL(n.href)
                                        : void WebBrowser.openBrowserAsync(
                                              n.href,
                                          )
                                }
                            >
                                <Inlines nodes={n.children} />
                            </Text>
                        );
                }
            })}
        </>
    );
}

/** Renders a support message's Markdown with the app's type scale. */
export function MarkdownView({
    source,
    testID,
}: {
    source: string;
    testID?: string;
}) {
    const { colors, spacing, radius } = useTheme();
    const blocks = useMemo(() => parseMarkdown(source), [source]);
    return (
        <View testID={testID} style={{ gap: spacing.sm }}>
            {blocks.map((b, i) => {
                switch (b.type) {
                    case 'heading':
                        return (
                            <Text
                                key={i}
                                role="heading"
                                variant={b.level === 1 ? 'heading' : 'label'}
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
                                        }}
                                    >
                                        <Text color="textMuted">
                                            {b.ordered ? `${j + 1}.` : '•'}
                                        </Text>
                                        <Text style={{ flex: 1 }} selectable>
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
                                    borderLeftColor: colors.borderStrong,
                                    paddingLeft: spacing.sm,
                                }}
                            >
                                <Text color="textMuted" selectable>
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
                                <Text
                                    style={{ fontFamily: 'monospace' }}
                                    selectable
                                >
                                    {b.text}
                                </Text>
                            </View>
                        );
                }
            })}
        </View>
    );
}
