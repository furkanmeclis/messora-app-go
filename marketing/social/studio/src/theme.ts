/** Website palette (apps/website/src/styles/global.css). */
export const c = {
  night950: "#070B15", night: "#0B1220", night2: "#0F1729", night3: "#18233B", night4: "#24304B",
  indigo: "#3B4CCA", indigoD: "#2B38A0", indigoL: "#5B6BF0", indigo200: "#C5CCF2", indigoSoft: "#E9ECFB",
  mint: "#2DD4A7", mintSoft: "#DDF8EF", mintInk: "#0E6B53",
  coral: "#FF7A59", coralSoft: "#FFEDE7", coralInk: "#B23A1C",
  fog: "#F4F6FB", fog2: "#ECEFF7", line: "#E3E7F2", line2: "#D5DAE8", white: "#FFFFFF",
  ink: "#0B1220", ink2: "#2A3347", muted: "#4A5468", mutedD: "#A3AECA", onDark: "#F4F6FB",
} as const;

export type ThemeName = "night" | "indigo" | "fog" | "mint" | "coral";

export interface Theme {
  name: ThemeName;
  dark: boolean;
  bg: string;
  fg: string;
  muted: string;
  /** Colour of small accents: numbers, dots, the current step. */
  accent: string;
  /** Raised surfaces and the text on them. */
  card: string; cardFg: string; cardMuted: string; cardLine: string;
  /** The oversized message bubble of a cover. */
  bubble: string; bubbleFg: string; bubbleMuted: string;
  /** Logo bubble colour on this ground. */
  mark: string; markLetter: string; markDot: string;
}

export const themes: Record<ThemeName, Theme> = {
  night: { name: "night", dark: true, bg: c.night, fg: c.onDark, muted: c.mutedD, accent: c.mint, card: "#152039", cardFg: c.onDark, cardMuted: c.mutedD, cardLine: "rgba(255,255,255,.12)", bubble: c.indigo, bubbleFg: "#fff", bubbleMuted: c.indigo200, mark: c.indigoL, markLetter: "#fff", markDot: c.mint },
  indigo: { name: "indigo", dark: true, bg: c.indigo, fg: "#fff", muted: "#D9DEFA", accent: c.mint, card: "#fff", cardFg: c.ink, cardMuted: c.muted, cardLine: c.line, bubble: "#fff", bubbleFg: c.ink, bubbleMuted: c.muted, mark: "#fff", markLetter: c.indigo, markDot: c.mint },
  fog: { name: "fog", dark: false, bg: c.fog, fg: c.ink, muted: c.muted, accent: c.indigo, card: "#fff", cardFg: c.ink, cardMuted: c.muted, cardLine: c.line2, bubble: "#fff", bubbleFg: c.ink, bubbleMuted: c.muted, mark: c.indigo, markLetter: "#fff", markDot: c.mint },
  mint: { name: "mint", dark: false, bg: c.mint, fg: c.night, muted: "#0C4638", accent: c.night, card: "#fff", cardFg: c.ink, cardMuted: c.muted, cardLine: "#CFEDE3", bubble: c.night, bubbleFg: c.onDark, bubbleMuted: c.mutedD, mark: c.night, markLetter: "#fff", markDot: c.mint },
  coral: { name: "coral", dark: false, bg: c.coral, fg: c.night, muted: "#4A1C10", accent: c.night, card: "#fff", cardFg: c.ink, cardMuted: c.muted, cardLine: "#FFD6CA", bubble: c.night, bubbleFg: c.onDark, bubbleMuted: c.mutedD, mark: c.night, markLetter: "#fff", markDot: c.mint },
};

export const font = { head: "Jakarta, sans-serif", body: "Inter, sans-serif" } as const;
