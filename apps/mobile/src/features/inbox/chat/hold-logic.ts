import { REACTIONS } from './reactions';

/**
 * The layout of the long-press menu (WhatsApp's): the message lifts, the
 * reactions sit above it and the actions below, all kept on the screen.
 * Plain numbers, so the finger can slide over it and choose by position.
 */
export type Rect = { x: number; y: number; width: number; height: number };

/** The long press that opens the menu (ms). */
export const HOLD_MS = 280;
/** The finger has to travel this far before letting go chooses. */
export const SLIDE_MIN = 14;
export const BAR = { slot: 44, padding: 6, height: 52 };
export const MENU_WIDTH = 248;
const GAP = 8;
const MARGIN = 12;
/** A long message is cut to leave room for the menu, not below this. */
const MIN_BUBBLE = 72;

export type HoldLayout = {
    /** The message: where it goes, and how much of it shows. */
    bubble: Rect;
    bar: Rect | null;
    menu: Rect;
    rowHeight: number;
    /** A menu taller than the screen scrolls. */
    rows: number;
};

const clamp = (v: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(Math.max(lo, hi), v));

export function holdLayout({
    rect,
    screen,
    outbound,
    choices,
    rows,
    rowHeight,
}: {
    rect: Rect;
    screen: { width: number; height: number; top: number; bottom: number };
    outbound: boolean;
    /** Reactions in the bar with its "+"; 0 without a bar. */
    choices: number;
    rows: number;
    rowHeight: number;
}): HoldLayout {
    const top = screen.top + GAP;
    const bottom = screen.height - screen.bottom - GAP;
    const bar = choices ? BAR.height + GAP : 0;
    const menuHeight = Math.min(
        rows * rowHeight,
        Math.max(rowHeight * 2, bottom - top - bar - MIN_BUBBLE - GAP),
    );
    const room = bottom - top - bar - menuHeight - GAP;
    const height = Math.min(rect.height, Math.max(MIN_BUBBLE, room));
    const y = clamp(rect.y, top + bar, bottom - menuHeight - GAP - height);
    const align = (width: number) =>
        clamp(
            outbound ? rect.x + rect.width - width : rect.x,
            MARGIN,
            screen.width - MARGIN - width,
        );
    const barWidth = Math.min(
        choices * BAR.slot + BAR.padding * 2,
        screen.width - MARGIN * 2,
    );
    const menuWidth = Math.min(MENU_WIDTH, screen.width - MARGIN * 2);
    return {
        bubble: { x: rect.x, y, width: rect.width, height },
        bar: choices
            ? {
                  x: align(barWidth),
                  y: y - bar,
                  width: barWidth,
                  height: BAR.height,
              }
            : null,
        menu: {
            x: align(menuWidth),
            y: y + height + GAP,
            width: menuWidth,
            height: menuHeight,
        },
        rowHeight,
        rows,
    };
}

export type HoldTarget =
    { kind: 'reaction'; index: number } | { kind: 'action'; index: number };

/** What lies under the finger. The bar is easier to hit than it looks. */
export function holdTarget(
    l: HoldLayout,
    choices: number,
    x: number,
    y: number,
): HoldTarget | null {
    if (l.bar && y >= l.bar.y - 24 && y <= l.bar.y + l.bar.height + 4) {
        const inner = l.bar.width - BAR.padding * 2;
        const at = Math.floor(
            (x - l.bar.x - BAR.padding) / (inner / Math.max(1, choices)),
        );
        if (at >= 0 && at < choices) return { kind: 'reaction', index: at };
    }
    if (
        x >= l.menu.x &&
        x <= l.menu.x + l.menu.width &&
        y >= l.menu.y &&
        y < l.menu.y + l.menu.height
    ) {
        const at = Math.floor((y - l.menu.y) / l.rowHeight);
        if (at >= 0 && at < l.rows) return { kind: 'action', index: at };
    }
    return null;
}

/** The six reactions, with the business's own one always among them. */
export function reactionChoices(mine: string): string[] {
    const six = [...REACTIONS] as string[];
    if (!mine || six.includes(mine)) return six;
    return [...six.slice(0, 5), mine];
}
