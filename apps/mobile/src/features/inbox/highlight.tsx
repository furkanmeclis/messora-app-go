import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { useTheme } from '@/design/theme';
import type { ColorScheme } from '@/design/tokens';
import {
    findRanges,
    splitRanges,
    type Range,
} from '@/features/templates/search';

/** A marked match: its own ink, so it reads on every background. */
const MARK: Record<ColorScheme, { backgroundColor: string; color: string }> = {
    light: { backgroundColor: '#FFE08A', color: '#121319' },
    dark: { backgroundColor: '#F0B13F', color: '#0B0C11' },
};

/**
 * text[from, to) for use inside a `Text`, with the parts in ranges marked.
 * Pieces of the text itself, never markup built from it.
 */
export function marked(
    text: string,
    ranges: readonly Range[],
    scheme: ColorScheme,
    key: string,
    from = 0,
    to = text.length,
): ReactNode[] {
    return splitRanges(text, ranges, from, to).map((p, i) =>
        p.hit ? (
            <Text key={`${key}.m${i}`} style={MARK[scheme]}>
                {p.text}
            </Text>
        ) : (
            p.text
        ),
    );
}

/** Plain text with the words of a search marked; put it inside a `Text`. */
export function Marked({
    text,
    words,
}: {
    text: string;
    words?: readonly string[];
}) {
    const { scheme } = useTheme();
    if (!words?.length) return text;
    const ranges = findRanges(text, words);
    return ranges.length ? marked(text, ranges, scheme, 'm') : text;
}
