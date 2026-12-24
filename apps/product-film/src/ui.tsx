import { Loader2, Sparkles, type LucideIcon } from "lucide-react";
import React from "react";
import { mixColor } from "./motion";
import { font, panel, site, tones } from "./theme";

/** A customer's initials on a colour of their own (contact-avatar.tsx). */
export const Avatar: React.FC<{
  readonly name: string;
  readonly tone: number;
  readonly size: number;
  readonly style?: React.CSSProperties;
  readonly initialsOpacity?: number;
  /** 0 = in front, 1 = lost in the night. */
  readonly shade?: number;
}> = ({ name, tone, size, style, initialsOpacity = 1, shade = 0 }) => {
  const colour = tones[tone % tones.length] ?? tones[0];
  const words = name.replace(/^\+/, "").split(/\s+/);
  const initials = words.length === 1 ? name : /^\d/.test(words[0] ?? "") ? "#" : words.map((w) => w[0]).join("").slice(0, 2);
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        backgroundColor: mixColor(colour.bg, site.night4, shade),
        color: mixColor(colour.fg, "#c3cbe6", Math.min(1, shade * 1.8)),
        fontFamily: font.body,
        fontWeight: 600,
        fontSize: size * 0.36,
        lineHeight: 1,
        flex: "none",
        ...style,
      }}
    >
      <span style={{ opacity: initialsOpacity }}>{initials}</span>
    </div>
  );
};

export const AiBadge: React.FC<{
  readonly label: string;
  readonly style?: React.CSSProperties;
}> = ({ label, style }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 5,
      height: 30,
      padding: "0 11px",
      borderRadius: 9,
      backgroundColor: panel.ai,
      color: "#fff",
      fontFamily: font.body,
      fontWeight: 600,
      fontSize: 18,
      lineHeight: 1,
      ...style,
    }}
  >
    <Sparkles size={16} strokeWidth={2.4} />
    {label}
  </span>
);

export const Button: React.FC<{
  readonly children: React.ReactNode;
  readonly icon?: LucideIcon;
  readonly variant?: "primary" | "outline";
  readonly size?: number;
  readonly pressed?: number;
  readonly style?: React.CSSProperties;
}> = ({ children, icon: Icon, variant = "primary", size = 21, pressed = 0, style }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: size * 0.45,
      height: size * 2.35,
      padding: `0 ${size * 0.9}px`,
      borderRadius: size * 0.62,
      boxSizing: "border-box",
      fontFamily: font.body,
      fontWeight: 600,
      fontSize: size,
      lineHeight: 1,
      whiteSpace: "nowrap",
      scale: String(1 - pressed * 0.035),
      filter: `brightness(${1 - pressed * 0.12})`,
      ...(variant === "primary"
        ? { backgroundColor: panel.primary, color: panel.primaryForeground }
        : {
            backgroundColor: panel.card,
            color: panel.foreground,
            boxShadow: `inset 0 0 0 1.5px ${panel.input}`,
          }),
      ...style,
    }}
  >
    {Icon && <Icon size={size * 1.12} strokeWidth={2.1} />}
    {children}
  </span>
);

export const Spinner: React.FC<{ readonly size: number; readonly turn: number }> = ({ size, turn }) => (
  <Loader2 size={size} strokeWidth={2.4} style={{ rotate: `${turn}deg` }} />
);

/** Pointer for the two clicks of the film; `press` runs 0 → 1 → 0. */
export const Pointer: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly opacity: number;
  readonly press: number;
}> = ({ x, y, opacity, press }) => (
  <svg
    width={46}
    height={46}
    viewBox="0 0 24 24"
    style={{
      position: "absolute",
      left: x,
      top: y,
      opacity,
      scale: String(1 - press * 0.14),
      transformOrigin: "20% 10%",
      filter: "drop-shadow(0 5px 9px rgba(11,18,32,.35))",
    }}
  >
    <path
      d="M5 2.6v16.1l4.2-3.9 2.6 6 3-1.3-2.6-5.9h5.7z"
      fill="#0B1220"
      stroke="#fff"
      strokeWidth={1.5}
      strokeLinejoin="round"
    />
  </svg>
);

export const cardShadow =
  "0 0 0 1px rgba(255,255,255,.08), 0 2px 6px rgba(7,11,21,.18), 0 60px 120px -30px rgba(3,6,14,.75), 0 30px 70px -30px rgba(59,76,202,.45)";
