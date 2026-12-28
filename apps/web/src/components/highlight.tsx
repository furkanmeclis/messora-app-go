import { findRanges, splitRanges } from '@/lib/template-search';

/** Readable on the page and on a WhatsApp bubble, light and dark. */
export const MARK =
    'rounded-[3px] bg-amber-200 text-amber-950 dark:bg-amber-400 dark:text-amber-950';

/** Text with the words of a search (searchWords) marked. */
export function Highlight({
    text,
    words = [],
}: {
    text: string;
    words?: string[];
}) {
    const ranges = findRanges(text, words);
    if (ranges.length === 0) return text;
    return splitRanges(text, ranges).map((p, i) =>
        p.hit ? (
            <mark key={i} className={MARK}>
                {p.text}
            </mark>
        ) : (
            p.text
        ),
    );
}
