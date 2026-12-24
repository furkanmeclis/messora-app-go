import React, { useLayoutEffect, useMemo, useRef } from "react";
import { cancelRender, useCurrentFrame } from "remotion";
import { out, ramp } from "./motion";
import { font, site } from "./theme";

let context: CanvasRenderingContext2D | null = null;

/** Width of a line of text in pixels. */
export const textWidth = (
  text: string,
  size: number,
  weight: 400 | 600 | 700 | 800 = 400,
  family: string = font.body,
  tracking = 0,
) => {
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("No 2D canvas to measure text");
  context.font = `${weight} ${size}px ${family}`;
  return context.measureText(text).width + text.length * tracking * size;
};

const TRACKING = -0.028;
const WORD_SPACING = 0.05;
const headWidth = (text: string) =>
  textWidth(text, 100, 800, font.head, TRACKING) / 100 + (text.split(" ").length - 1) * WORD_SPACING;

/** Splits words over `count` lines so that the longest line is as short as possible. */
const balance = (words: string[], count: number): string[] => {
  if (count === 1) return [words.join(" ")];
  let best: string[] = [];
  let bestWidth = Infinity;
  for (let i = 1; i <= words.length - count + 1; i++) {
    const lines = [words.slice(0, i).join(" "), ...balance(words.slice(i), count - 1)];
    const width = Math.max(...lines.map(headWidth));
    if (width < bestWidth) {
      best = lines;
      bestWidth = width;
    }
  }
  return best;
};

/** Size and balanced lines of a headline: as few lines as possible without getting much smaller. */
export const setHeadline = (text: string, width: number, maxSize: number, maxLines: number) => {
  const words = text.split(" ");
  let best = { size: 0, lines: [text] };
  for (let count = 1; count <= Math.min(maxLines, words.length); count++) {
    const lines = balance(words, count);
    const size = Math.min(maxSize, width / Math.max(...lines.map(headWidth)));
    if (size > best.size + 0.5) best = { size, lines };
    if (best.size >= maxSize * 0.84) break;
  }
  return best;
};

type Setting = ReturnType<typeof setHeadline>;

/** Lines of a headline rising out of their own baseline, one after another. */
export const Headline: React.FC<{
  readonly setting: Setting;
  readonly from: number;
  readonly until: number;
  readonly color?: string;
  readonly align?: "left" | "center";
  readonly exit?: number;
}> = ({ setting, from, until, color = site.onDark, align = "left", exit = 12 }) => {
  const frame = useCurrentFrame();
  const leave = ramp(frame, until, exit, out);
  return (
    <div
      style={{
        fontFamily: font.head,
        fontWeight: 800,
        fontSize: setting.size,
        letterSpacing: `${TRACKING}em`,
        wordSpacing: `${WORD_SPACING}em`,
        lineHeight: 1.1,
        color,
        textAlign: align,
        whiteSpace: "nowrap",
        opacity: 1 - leave,
        translate: `0px ${-18 * leave}px`,
      }}
    >
      {setting.lines.map((line, i) => (
        <div
          key={line}
          style={{ overflow: "hidden", padding: "0.12em 0.1em 0.2em", margin: "-0.16em -0.1em" }}
        >
          <div style={{ translate: `0px ${(1 - ramp(frame, from + i * 4, 28)) * 128}%` }}>
            {line}
          </div>
        </div>
      ))}
    </div>
  );
};

/** The narrowest width that keeps a paragraph on as few lines as `max` allows. */
export const snugWidth = (text: string, size: number, max: number) => {
  const words = text.split(" ");
  const lines = (width: number) => {
    let count = 1;
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size) > width) {
        count++;
        line = word;
      } else line = next;
    }
    return count;
  };
  const target = lines(max);
  let low = Math.max(...words.map((w) => textWidth(w, size)));
  let high = Math.min(max, textWidth(text, size));
  while (high - low > 1) {
    const middle = (low + high) / 2;
    if (lines(middle) > target) low = middle;
    else high = middle;
  }
  return Math.ceil(high) + 2;
};

/** A line of interface text. The render stops if a language does not fit its place. */
export const Line: React.FC<{
  readonly children: string;
  readonly style?: React.CSSProperties;
}> = ({ children, style }) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.scrollWidth > el.clientWidth + 1) {
      cancelRender(
        new Error(`Text does not fit (${el.scrollWidth} > ${el.clientWidth} px): "${children}"`),
      );
    }
  }, [children]);
  return (
    <div ref={ref} style={{ whiteSpace: "nowrap", minWidth: 0, lineHeight: 1.3, ...style }}>
      {children}
    </div>
  );
};

export const useHeadline = (text: string, width: number, maxSize: number, maxLines: number) =>
  useMemo(() => setHeadline(text, width, maxSize, maxLines), [text, width, maxSize, maxLines]);
