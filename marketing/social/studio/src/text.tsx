import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { cancelRender } from "remotion";
import { useAnim } from "./anim";
import { font } from "./theme";

let context: CanvasRenderingContext2D | null = null;
export const textWidth = (text: string, size: number, weight = 400, family: string = font.body, tracking = 0) => {
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("No 2D canvas to measure text");
  context.font = `${weight} ${size}px ${family}`;
  return context.measureText(text).width + text.length * tracking * size;
};

const TRACKING = -0.032;
const headWidth = (text: string) => textWidth(text, 100, 800, font.head, TRACKING) / 100;

/** Every way to put the words on `count` lines. */
const splits = (words: string[], count: number): string[][] =>
  count === 1 ? [[words.join(" ")]] : Array.from({ length: words.length - count + 1 }, (_, i) => splits(words.slice(i + 1), count - 1).map((rest) => [words.slice(0, i + 1).join(" "), ...rest])).flat();

/** The one whose longest line is short and whose lines are alike: no word stands alone if it can be helped. */
const balance = (words: string[], count: number): string[] => {
  let best: string[] = [];
  let least = Infinity;
  for (const lines of splits(words, count)) {
    const widths = lines.map(headWidth);
    const cost = Math.max(...widths) * 1.3 - Math.min(...widths) * 0.3;
    if (cost < least) { best = lines; least = cost; }
  }
  return best;
};

/** Size and lines of a headline for a width: "\n" in a text forces a break. */
export const setHeadline = (text: string, width: number, maxSize: number, maxLines: number, maxHeight = Infinity) => {
  const forced = text.split("\n");
  const LINE = 1.08;
  if (forced.length > 1) {
    const size = Math.min(maxSize, width / Math.max(...forced.map(headWidth)), maxHeight / (forced.length * LINE));
    return { size, lines: forced };
  }
  const words = text.split(" ");
  let best = { size: 0, lines: [text] };
  for (let count = 1; count <= Math.min(maxLines, words.length); count++) {
    const lines = balance(words, count);
    const size = Math.min(maxSize, width / Math.max(...lines.map(headWidth)), maxHeight / (count * LINE));
    if (size > best.size + 0.5) best = { size, lines };
    if (best.size >= maxSize * 0.98) break;
  }
  return best;
};

/** A headline that chooses its size; its lines rise from their own baseline. */
export const Head: React.FC<{
  readonly children: string; readonly width: number; readonly max: number; readonly lines?: number;
  readonly maxHeight?: number; readonly color?: string; readonly at?: number; readonly align?: "left" | "center";
  readonly mark?: string;
}> = ({ children, width, max, lines = 4, maxHeight, color, at = 0, align = "left", mark }) => {
  const setting = useMemo(() => setHeadline(children, width, max, lines, maxHeight), [children, width, max, lines, maxHeight]);
  const anim = useAnim();
  return (
    <div style={{ fontFamily: font.head, fontWeight: 800, fontSize: setting.size, letterSpacing: `${TRACKING}em`, lineHeight: 1.08, color, textAlign: align, whiteSpace: "nowrap" }}>
      {setting.lines.map((line, i) => (
        <div key={i} style={{ overflow: "hidden", padding: "0.1em 0.08em 0.2em", margin: "-0.1em -0.08em -0.2em" }}>
          <div style={{ transform: `translateY(${(1 - anim(at + i * 0.1, 0.7)) * 125}%)` }}>
            {mark && line.includes(mark) ? <>{line.split(mark)[0]}<span style={{ color: "var(--hl)" }}>{mark}</span>{line.split(mark)[1]}</> : line}
          </div>
        </div>
      ))}
    </div>
  );
};

/** A paragraph that appears as a whole. */
export const P: React.FC<{ readonly children: React.ReactNode; readonly size?: number; readonly color?: string; readonly weight?: number; readonly at?: number; readonly style?: React.CSSProperties }> = ({ children, size = 38, color, weight = 400, at = 0.25, style }) => {
  const p = useAnim()(at, 0.6);
  return <div style={{ fontFamily: font.body, fontSize: size, fontWeight: weight, lineHeight: 1.42, color, opacity: p, transform: `translateY(${(1 - p) * 24}px)`, textWrap: "pretty", whiteSpace: "pre-line", ...style }}>{children}</div>;
};

/**
 * Gives its content the room that is left. `flow` sets text as large as fits: the content is laid out
 * narrower and scaled up, so lines break anew. Without it a drawing keeps its proportions; `bleed` lets it
 * run over the lower edge. Rendering stops when a text is too long to stay readable.
 */
export const Fit: React.FC<{ readonly children: React.ReactNode; readonly width: number; readonly max?: number; readonly min?: number; readonly bleed?: boolean; readonly flow?: boolean; readonly align?: "top" | "center" | "bottom"; readonly name?: string }> = ({ children, width, max = 1.2, min = 0.62, bleed = false, flow = false, align = "center", name = "content" }) => {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [s, setScale] = useState(max);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const o = outer.current, n = inner.current;
    if (!o || !n) return;
    if (flow) {
      if (n.offsetHeight * s > o.clientHeight + 1) {
        if (s - 0.03 < min) cancelRender(new Error(`The ${name} is too long: "${n.innerText.slice(0, 60)}…" would shrink below ${min}`));
        setScale(s - 0.03);
      }
    } else {
      const next = Math.min(max, o.clientWidth / width, bleed ? Infinity : o.clientHeight / n.offsetHeight);
      if (next < min) cancelRender(new Error(`The ${name} does not fit: it would shrink to ${next.toFixed(2)}`));
      setScale(next);
    }
    setH(n.offsetHeight);
  }, [width, max, min, bleed, flow, children, name, s]);
  const w = flow ? width / s : width;
  return (
    <div ref={outer} style={{ flex: 1, minHeight: 0, width: "100%", position: "relative" }}>
      <div ref={inner} style={{ position: "absolute", width: w, left: "50%", marginLeft: (-w * s) / 2, top: bleed || align === "top" ? 0 : align === "center" ? `calc(50% - ${(h * s) / 2}px)` : `calc(100% - ${h * s}px)`, transform: `scale(${s})`, transformOrigin: "0 0" }}>{children}</div>
    </div>
  );
};
