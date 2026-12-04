/**
 * The bottom of the chat: the composer stands on the keyboard or on the
 * attachment panel, whichever is higher, so swapping one for the other
 * moves nothing. Heights in points; `bottom` is the home indicator's inset,
 * which the composer keeps under itself while nothing is open.
 */
export const MIN_PANEL = 260;

/** The panel takes the keyboard's height, within the window's limits. */
export function panelHeight(
    keyboard: number,
    windowHeight: number,
    bottom: number,
): number {
    // A keyboard may be tall (small phones, landscape); a guess may not.
    const share = keyboard > 0 ? 0.6 : 0.45;
    const max = Math.max(MIN_PANEL, Math.round(windowHeight * share));
    const wanted = keyboard > 0 ? keyboard : 300 + bottom;
    return Math.round(Math.min(max, Math.max(MIN_PANEL, wanted)));
}

/** How far the composer is lifted. */
export function dockLift(
    keyboard: number,
    progress: number,
    panel: number,
    bottom: number,
): number {
    'worklet';
    return Math.max(0, keyboard - bottom * progress, panel);
}

/** Columns of the panel's icons: fewer when the text is large. */
export function gridColumns(width: number, fontScale: number): number {
    if (fontScale >= 1.35) return width >= 600 ? 4 : 3;
    return width >= 600 ? 6 : 4;
}
