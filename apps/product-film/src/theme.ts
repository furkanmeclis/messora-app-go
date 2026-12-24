/** Website palette (apps/website/src/styles/global.css). */
export const site = {
  night950: "#070B15",
  night: "#0B1220",
  night4: "#24304B",
  indigo: "#3B4CCA",
  indigoBright: "#5B6BF0",
  indigo200: "#C5CCF2",
  mint: "#2DD4A7",
  coral: "#FF7A59",
  onDark: "#F4F6FB",
  mutedDark: "#A3AECA",
} as const;

/** Light theme of the panel (apps/web/src/app/globals.css) and its chat colours. */
export const panel = {
  background: "oklch(0.992 0.002 277)",
  foreground: "#15161c",
  card: "#ffffff",
  muted: "oklch(0.962 0.007 277)",
  mutedForeground: "#62646f",
  primary: "oklch(0.52 0.205 277)",
  primaryForeground: "oklch(0.985 0.012 277)",
  border: "oklch(0.912 0.008 277)",
  input: "oklch(0.89 0.01 277)",
  sidebar: "oklch(0.976 0.01 277)",
  sidebarAccent: "oklch(0.935 0.045 277)",
  sidebarAccentForeground: "oklch(0.3 0.123 277)",
  success: "oklch(0.6 0.14 155)",
  destructive: "oklch(0.577 0.215 27)",
  chat: "#efeae2",
  bubbleIn: "#ffffff",
  bubbleOut: "#d9fdd3",
  bubbleText: "#111b21",
  ai: "#7c3aed",
  aiBubble: "#ede9fe",
  aiText: "#6d28d9",
} as const;

/** Avatar tones of the panel (contact-avatar.tsx), mixed on white. */
export const tones = [
  { bg: "#fde2e7", fg: "#be123c" },
  { bg: "#d9f0fd", fg: "#0369a1" },
  { bg: "#e4e7f0", fg: "#4a5468" },
  { bg: "#fdecd0", fg: "#b45309" },
  { bg: "#d6f3e6", fg: "#047857" },
  { bg: "#d5f2ef", fg: "#0f766e" },
] as const;

export const font = {
  head: "Jakarta, sans-serif",
  body: "Inter, sans-serif",
} as const;
