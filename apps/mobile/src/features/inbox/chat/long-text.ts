/**
 * "Read more" on long messages, as in WhatsApp: a text longer than
 * `MAX_LINES` shows its first `SHOWN_LINES`. The line count is a lower
 * bound (as if every letter were narrow), so "read more" always has more
 * to show.
 */
export const MAX_LINES = 16;
export const SHOWN_LINES = 12;

/** The fewest lines a text can take in a bubble of this width. */
export function leastLines(
    text: string,
    width: number,
    fontSize: number,
): number {
    // Latin text averages about half an em per letter; 0.4 stays below it.
    const perLine = Math.max(8, Math.floor(width / (fontSize * 0.4)));
    let lines = 0;
    for (const line of text.split('\n'))
        lines += Math.max(1, Math.ceil(line.length / perLine));
    return lines;
}

export function isLong(text: string, width: number, fontSize: number): boolean {
    return leastLines(text, width, fontSize) > MAX_LINES;
}

/**
 * Which messages were opened. Kept outside the list: its rows are reused,
 * and a message stays open while the person scrolls away and back.
 */
const open = new Set<string>();
export const wasExpanded = (id: string) => open.has(id);
export const expand = (id: string) => void open.add(id);
