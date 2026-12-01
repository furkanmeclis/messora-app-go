/**
 * The room a bubble's last line keeps for the time and ticks (WhatsApp's
 * trick): the text ends with figure spaces (U+2007) as wide as the time,
 * the ticks and a gap, so a short last line widens the bubble and a long
 * one wraps before the time, which is drawn over that room.
 *
 * Only spaces: no digits or letters hidden with a transparent colour,
 * which Android drew in full ("00:00" on every bubble). A figure space has
 * no glyph, does not break the line and is not trimmed at a line's end
 * (unlike a normal space), so it holds the room on both platforms.
 */

/** Figure space: as wide as a digit, never a line break. */
export const FIGURE_SPACE = ' ';

/** The time's text size (caption2) the room is measured against. */
const META_FONT = 11;
/** Room between the text and the time. */
const GAP = 6;
/** A tick (or the clock, the failed mark) and the gap before it. */
const TICK = 3 + 15;
/** The offline cloud and its gap. */
const OFFLINE = 3 + 12;
/**
 * A figure space's width in em, on the narrow side (Roboto's digits are
 * 0.56 em, SF's tabular digits wider), so the room errs on the wide side.
 */
const FIGURE_EM = 0.55;

/** The time's width in points at caption2 (wide estimates per character). */
export function metaTextWidth(time: string): number {
    let em = 0;
    for (const ch of time) {
        if (/\d/.test(ch)) em += 0.62;
        else if (/[:.,]/.test(ch)) em += 0.3;
        else if (/\s/.test(ch)) em += 0.28;
        else em += 0.72;
    }
    return em * META_FONT;
}

/**
 * The figure spaces to end a bubble's text with, for its time (as shown),
 * whether it has ticks (our messages) and the offline mark, in a text of
 * `fontSize` (the spaces take the text's own size).
 */
export function metaSpacer({
    time,
    ticks,
    offline,
    fontSize,
}: {
    time: string;
    ticks: boolean;
    offline?: boolean;
    fontSize: number;
}): string {
    const width =
        GAP +
        metaTextWidth(time || '00:00') +
        (ticks ? TICK : 0) +
        (offline ? OFFLINE : 0);
    const count = Math.ceil(width / (FIGURE_EM * fontSize));
    return FIGURE_SPACE.repeat(Math.max(2, count));
}
