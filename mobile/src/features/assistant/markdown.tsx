import { Fragment, useMemo } from 'react';
import { Linking, ScrollView, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { Text } from '@/ui';

import { parseMarkdown, type Inline } from './logic';

function Spans({ inline }: { inline: Inline[] }) {
    const { colors } = useTheme();
    return (
        <>
            {inline.map((s, i) => {
                switch (s.kind) {
                    case 'bold':
                        return (
                            <Text key={i} variant="bodyStrong">
                                {s.text}
                            </Text>
                        );
                    case 'italic':
                        return (
                            <Text key={i} style={{ fontStyle: 'italic' }}>
                                {s.text}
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
                                {s.text}
                            </Text>
                        );
                    case 'link':
                        return (
                            <Text
                                key={i}
                                role="link"
                                color="primary"
                                style={{ textDecorationLine: 'underline' }}
                                onPress={() => void Linking.openURL(s.href)}
                            >
                                {s.text}
                            </Text>
                        );
                    default:
                        return <Fragment key={i}>{s.text}</Fragment>;
                }
            })}
        </>
    );
}

/**
 * An answer's Markdown, in the subset the assistant writes: paragraphs,
 * headings, lists, code, tables, bold, italic and https links. The text is
 * the model's, so links other than https and mailto stay plain text.
 */
export function Markdown({ text }: { text: string }) {
    const { colors, spacing, radius } = useTheme();
    const blocks = useMemo(() => parseMarkdown(text), [text]);
    return (
        <View style={{ gap: spacing.sm }}>
            {blocks.map((b, i) => {
                switch (b.kind) {
                    case 'heading':
                        return (
                            <Text key={i} variant="bodyStrong" role="heading">
                                <Spans inline={b.inline} />
                            </Text>
                        );
                    case 'paragraph':
                        return (
                            <Text key={i} selectable>
                                <Spans inline={b.inline} />
                            </Text>
                        );
                    case 'list':
                        return (
                            <View key={i} style={{ gap: spacing.xxs }}>
                                {b.items.map((item, j) => (
                                    <View
                                        key={j}
                                        style={{
                                            flexDirection: 'row',
                                            gap: spacing.xs,
                                        }}
                                    >
                                        <Text color="textMuted">
                                            {b.ordered ? `${j + 1}.` : '•'}
                                        </Text>
                                        <Text style={{ flex: 1 }} selectable>
                                            <Spans inline={item} />
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        );
                    case 'code':
                        return (
                            <ScrollView
                                key={i}
                                horizontal
                                style={{
                                    backgroundColor: colors.surfaceSunken,
                                    borderRadius: radius.md,
                                }}
                                contentContainerStyle={{ padding: spacing.sm }}
                            >
                                <Text
                                    selectable
                                    style={{ fontFamily: 'monospace' }}
                                >
                                    {b.text}
                                </Text>
                            </ScrollView>
                        );
                    case 'table':
                        return (
                            <ScrollView key={i} horizontal>
                                <View
                                    style={{
                                        borderWidth: 1,
                                        borderColor: colors.border,
                                        borderRadius: radius.md,
                                    }}
                                >
                                    {b.rows.map((row, r) => (
                                        <View
                                            key={r}
                                            style={{
                                                flexDirection: 'row',
                                                borderTopWidth: r ? 1 : 0,
                                                borderTopColor: colors.border,
                                                backgroundColor: r
                                                    ? undefined
                                                    : colors.surfaceSunken,
                                            }}
                                        >
                                            {row.map((cell, c) => (
                                                <Text
                                                    key={c}
                                                    variant={
                                                        r ? 'caption' : 'label'
                                                    }
                                                    style={{
                                                        width: 140,
                                                        padding: spacing.xs,
                                                    }}
                                                >
                                                    <Spans inline={cell} />
                                                </Text>
                                            ))}
                                        </View>
                                    ))}
                                </View>
                            </ScrollView>
                        );
                }
                return null;
            })}
        </View>
    );
}
