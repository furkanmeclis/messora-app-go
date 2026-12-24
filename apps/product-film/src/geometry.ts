/** Places shared by neighbouring scenes, so that cuts match to the pixel. */
export const LIST = { x: 860, y: 90, rail: 96, width: 844, header: 132, row: 128 } as const;
export const LIST_CARD = {
  x: LIST.x,
  y: LIST.y,
  width: LIST.rail + LIST.width,
  height: LIST.header + LIST.row * 6,
} as const;

/** The thread stands to the right of the list; the camera pans until it sits at `screenX`. */
export const THREAD = { screenX: 120, y: 90, width: 1020, height: 900, gap: 160 } as const;
export const THREAD_X = LIST_CARD.x + LIST_CARD.width + THREAD.gap;
export const PAN = THREAD.screenX - THREAD_X;

/** The customer's portrait in the thread header, on screen. */
export const PORTRAIT = { size: 76, x: THREAD.screenX + 34, y: THREAD.y + 26 } as const;

/** 40 × 30 dots: the 1,200 people of the audience. */
export const DOTS = { x: 120, y: 292, columns: 40, rows: 30, cell: 22.4, radius: 7 } as const;
export const FIRST_DOT = { column: 19, row: 14 } as const;

export const MARK_LOOP = { size: 200, x: 860, y: 440 } as const;
export const MARK_CLOSING = { size: 156, y: 366 } as const;
