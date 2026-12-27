import { Headset, Lightbulb, ListChecks, MessageCircleQuestionMark, Smartphone, Store, type LucideIcon } from "lucide-react";
import React from "react";
import { AbsoluteFill } from "remotion";
import { useFonts } from "./fonts";
import { bubblePath, Ground, Logo } from "./kit";
import { Mark } from "./Mark";
import { Head, P } from "./text";
import { c, themes, type ThemeName } from "./theme";

declare const require: { context(dir: string, deep: boolean, match: RegExp): { (key: string): unknown } };
const texts = require.context("../../texts", true, /kit\.json$/);
interface KitWords { words: { tagline: string; line: string } }

const highlights: Record<string, [LucideIcon, ThemeName]> = {
  tips: [Lightbulb, "mint"], howto: [ListChecks, "indigo"], product: [Headset, "night"], sectors: [Store, "coral"], ask: [MessageCircleQuestionMark, "fog"], app: [Smartphone, "indigo"],
};
/** Width, height and the part every device shows (x, y, width, height). */
const covers: Record<string, { w: number; h: number; safe: [number, number, number, number]; head: number; body: number; bubble?: number }> = {
  facebook: { w: 1640, h: 720, safe: [230, 100, 1180, 520], head: 100, body: 34 },
  linkedin: { w: 2256, h: 382, safe: [560, 60, 1400, 262], head: 84, body: 36, bubble: 0.87 },
  x: { w: 1500, h: 500, safe: [440, 70, 950, 360], head: 76, body: 28, bubble: 0.88 },
  youtube: { w: 2560, h: 1440, safe: [560, 530, 1440, 380], head: 108, body: 38 },
};

export const kitSizes: Record<string, { width: number; height: number }> = {
  profile: { width: 1080, height: 1080 }, "profile-dark": { width: 1080, height: 1080 },
  ...Object.fromEntries(Object.entries(covers).map(([k, v]) => [`cover-${k}`, { width: v.w, height: v.h }])),
  ...Object.fromEntries(Object.keys(highlights).map((k) => [`highlight-${k}`, { width: 1080, height: 1920 }])),
};

export const Kit: React.FC<{ readonly id: string; readonly lang: string }> = ({ id, lang }) => {
  const ready = useFonts();
  if (!ready) return null;
  if (id.startsWith("profile")) {
    // Shown as a circle: the mark stays well inside it.
    const theme = themes[id === "profile" ? "indigo" : "night"];
    return <AbsoluteFill><Ground theme={theme} /><div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", paddingTop: 30 }}><Mark size={600} fill={theme.mark} ink={theme.markLetter} dotFill={theme.markDot} /></div></AbsoluteFill>;
  }
  if (id.startsWith("highlight-")) {
    const [Icon, name] = highlights[id.slice(10)]!;
    const theme = themes[name];
    return <AbsoluteFill><Ground theme={theme} /><div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}><Icon size={380} strokeWidth={1.7} color={theme.dark ? "#fff" : name === "fog" ? c.indigo : c.night} /></div></AbsoluteFill>;
  }
  const v = covers[id.slice(6)]!;
  const { tagline, line } = (texts(`./${lang}/kit.json`) as KitWords).words;
  const theme = themes.night;
  const [x, y, w, h] = v.safe;
  const wide = v.h < 400;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Ground theme={theme} />
      <svg width={v.w} height={v.h} style={{ position: "absolute" }}>
        <g transform={`translate(${v.w * (v.bubble ?? 0.8)} ${v.h * 0.42})`}><path d={bubblePath(v.w * 0.4, v.h * 0.42, v.h * 0.11, v.h * 0.12)} fill={c.indigo} /></g>
        <g transform={`translate(${v.w * 0.13} ${-v.h * 0.22}) scale(-1 1)`}><path d={bubblePath(v.w * 0.3, v.h * 0.5, v.h * 0.11, v.h * 0.12)} fill="#152039" /></g>
      </svg>
      <div style={{ position: "absolute", left: x, top: y, width: w, height: h, display: "flex", flexDirection: "column", justifyContent: "center", gap: wide ? 18 : v.head * 0.32, color: theme.fg }}>
        {!wide && <Logo theme={theme} size={v.head * 0.62} />}
        <Head width={wide ? w : w * 0.8} max={v.head} lines={2} maxHeight={h * 0.6}>{tagline}</Head>
        <P size={v.body} color={theme.muted}>{line}</P>
      </div>
    </AbsoluteFill>
  );
};
