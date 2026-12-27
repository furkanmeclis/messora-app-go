import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { Rise, useAnim, useStill } from "./anim";
import { BigBubble, bubblePath, Compare, Day, Dots, Facts, Flow, Ground, Inbox, Logo, Phone, Ring, Rows, TemplateCard, Thread, Window, type Msg, type Node, type Row } from "./kit";
import { Mark } from "./Mark";
import { Fit, Head, P } from "./text";
import { c, font, themes, type Theme, type ThemeName } from "./theme";

export type Layout = "bubble" | "say" | "thread" | "rows" | "compare" | "ring" | "template" | "facts" | "flow" | "dots" | "day" | "inbox" | "phone" | "window" | "table" | "big" | "cta";
export type Kind = "feed" | "story" | "reel" | "ad";

/** How a slide looks. The words are in texts/<lang>. */
export interface Design {
  layout: Layout; theme: ThemeName;
  /** Rows: numbers, ticks, ticks and crosses, or nothing. */
  marks?: "number" | "check" | "mixed" | "none";
  /** Picture in public/shots/<lang>. */
  shot?: string;
  /** Vertical shift of the picture inside the phone. */
  shift?: number;
  /** Ring: hours left at the end and at the start. */
  left?: number; from?: number;
  /** Dots: one in `every` is left out, or only the first `lit` are on. */
  every?: number; lit?: number;
  /** Room for a sticker at the foot of a story, in pixels. */
  sticker?: number;
  flip?: boolean; neutral?: boolean;
  /** Seconds at which the parts of a scene enter (videos). */
  at?: number; step?: number; times?: number[];
  /** Largest headline. */
  max?: number;
}

export interface Words {
  title: string; body?: string; mark?: string; series?: string; url?: string;
  rows?: (Row & { v?: string })[]; msgs?: Msg[];
  a?: { label: string; text: string; note?: string }; b?: { label: string; text: string; note?: string };
  template?: { name?: string; tag?: string; text: string; footer?: string; buttons?: string[] };
  card?: { title: string; chip?: string; button?: string };
  nodes?: Node[]; day?: { time: string; t: string; who?: string }[];
  inbox?: { title: string; empty: string; rows: { n: string; t: string; o?: string; ai?: boolean }[] };
  table?: { head: string[]; rows: string[][] };
  ring?: { label: string; sub: string };
  big?: string;
  /** Narration of a video scene (texts/<lang>/reels.json, ads.json). */
  say?: string;
}

/** The part of the canvas that no app covers with its own buttons and names. */
export const useBox = (kind: Kind) => {
  const { width: W, height: H } = useVideoConfig();
  const tall = H / W > 1.6;
  const x = tall ? 84 : W >= H ? 76 : 84;
  // Meta: keep 14 % at the top, 35 % at the foot and 6 % at the sides of 9:16 ads free.
  const top = tall ? 270 : x;
  const bottom = !tall ? x : kind === "ad" ? H - 672 : kind === "reel" ? H - 520 : H - 330;
  return { W, H, tall, wide: W >= H, x0: x, x1: W - x, y0: top, y1: tall ? bottom : H - x, w: W - 2 * x };
};

/** A cropped message bubble that fills the foot of a tall picture, where the apps put their buttons. */
const Foot: React.FC<{ readonly theme: Theme; readonly y: number }> = ({ theme, y }) => {
  const { width: W, height: H } = useVideoConfig();
  const anim = useAnim();
  const p = anim(0, 0.9) + 0.35 * anim(0, 9, (n) => n);
  const h = H - y + 400;
  const fill = theme.name === "night" ? "#121C33" : theme.name === "indigo" ? "#4557D6" : theme.name === "fog" ? "#E6EAF8" : theme.name === "mint" ? "#55DFBB" : "#FF9276";
  return <svg width={W + 400} height={h} viewBox={`0 0 ${W + 400} ${h}`} style={{ position: "absolute", left: 150, top: y + (1.35 - p) * 130 }}><path d={bubblePath(W + 400, h - 200, 130, 130)} fill={fill} /></svg>;
};

const Chrome: React.FC<{ readonly theme: Theme; readonly series?: string }> = ({ theme, series }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flex: "none" }}>
    <Logo theme={theme} size={46} />
    {series && <span style={{ font: `600 26px/1 ${font.body}`, color: theme.muted }}>{series}</span>}
  </div>
);

const Pages: React.FC<{ readonly theme: Theme; readonly page?: number; readonly pages?: number; readonly dots?: boolean }> = ({ theme, page = 0, pages = 1, dots = true }) =>
  pages > 1 ? (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flex: "none", height: 34 }}>
      <span style={{ display: "flex", gap: 12 }}>{dots && Array.from({ length: pages }, (_, i) => <i key={i} style={{ width: i === page ? 46 : 14, height: 14, borderRadius: 9, background: i === page ? theme.accent : theme.dark ? "rgba(255,255,255,.28)" : "rgba(11,18,32,.2)" }} />)}</span>
      {page < pages - 1 && <svg width="76" height="30" viewBox="0 0 76 30"><path d="M2 15h68M56 3l14 12-14 12" fill="none" stroke={theme.fg} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
    </div>
  ) : null;

const Table: React.FC<{ readonly t: { head: string[]; rows: string[][] }; readonly theme: Theme }> = ({ t, theme }) => (
  <div style={{ background: theme.card, color: theme.cardFg, borderRadius: 34, overflow: "hidden", font: `400 33px/1.35 ${font.body}`, boxShadow: theme.dark ? undefined : "0 30px 60px -30px rgba(11,18,32,.3)" }}>
    {[t.head, ...t.rows].map((r, i) => (
      <Rise key={i} at={0.4 + i * 0.35} by={14} style={{ display: "grid", gridTemplateColumns: `1.15fr ${"1fr ".repeat(r.length - 1)}`, gap: 24, padding: "28px 38px", borderTop: i ? `2px solid ${theme.cardLine}` : undefined, background: i === 0 ? (theme.name === "night" ? "rgba(91,107,240,.22)" : c.indigoSoft) : undefined, fontWeight: i === 0 ? 600 : 400 }}>
        {r.map((x, j) => <span key={j} style={{ fontWeight: j === 0 || i === 0 ? 600 : 400, color: i && j ? theme.cardMuted : i === 0 && theme.name !== "night" ? c.indigoD : undefined }}>{x}</span>)}
      </Rise>
    ))}
  </div>
);

export const shotPath = (lang: string, shot: string) => `shots/${lang}/${shot}`;

export const Slide: React.FC<{ readonly d: Design; readonly t: Words; readonly kind: Kind; readonly lang: string; readonly page?: number; readonly pages?: number; readonly ground?: boolean; readonly chrome?: boolean }> = ({ d, t, kind, lang, page = 0, pages = 1, ground = true, chrome = true }) => {
  const theme = themes[d.theme];
  const box = useBox(kind);
  const still = useStill();
  const { W, H, w, tall, wide } = box;
  const y1 = box.y1 - (d.sticker ?? 0);
  const inner = y1 - box.y0;
  const cover = kind === "feed" && page === 0;
  const at = d.at ?? 0.7;
  const hl = theme.accent === c.mint ? c.mint : theme.name === "fog" ? c.indigo : theme.fg;
  const vars = { "--hl": hl } as React.CSSProperties;
  const head = (max: number, lines = 3, share = 0.34) => (
    <div style={{ flex: "none", color: theme.fg, ...vars }}>
      <Head width={w} max={d.max ?? max} lines={lines} maxHeight={inner * share} mark={t.mark}>{t.title}</Head>
      {t.body && <P size={wide ? 32 : 37} color={theme.muted} style={{ marginTop: wide ? 16 : 24 }}>{t.body}</P>}
    </div>
  );
  const headMax = cover ? (wide ? 84 : 104) : tall ? (kind === "ad" ? 88 : 100) : wide ? 72 : 80;

  const column = (children: React.ReactNode, gap = wide ? 30 : tall && kind === "ad" ? 34 : 48) => (
    <div style={{ position: "absolute", left: box.x0, width: w, top: box.y0, height: inner, display: "flex", flexDirection: "column", gap }}>
      {chrome && <Chrome theme={theme} series={t.series} />}
      {children}
      {kind === "feed" && <Pages theme={theme} page={page} pages={pages} dots={d.layout !== "phone"} />}
    </div>
  );

  let content: React.ReactNode;
  switch (d.layout) {
    // The headline inside an oversized message that runs off the canvas.
    case "bubble": {
      const bw = W - box.x0 * (d.flip ? 1.1 : 0.6);
      const top = box.y0 + (chrome ? 120 : 0);
      const bh = y1 - top - (kind === "feed" ? 170 : 120);
      const tw = w - 70;
      content = (
        <>
          {column(<div style={{ flex: 1 }} />)}
          <div style={{ position: "absolute", top, left: d.flip ? undefined : box.x0, right: d.flip ? box.x0 : undefined }}>
            <BigBubble w={bw} h={bh} fill={theme.bubble} flip={d.flip} shadow={theme.name === "fog"} r={90} tail={96}>
              <div style={{ position: "absolute", left: d.flip ? undefined : 70, right: d.flip ? 70 : undefined, top: 0, bottom: 0, width: tw - (d.flip ? 0 : 10), display: "flex", flexDirection: "column", justifyContent: "center", gap: 34, color: theme.bubbleFg, "--hl": theme.bubble === c.indigo || theme.bubble === c.night ? c.mint : c.indigo } as React.CSSProperties}>
                <Head width={tw - 80} max={d.max ?? (tall ? 128 : wide ? 100 : 124)} lines={6} maxHeight={bh * (t.body ? 0.62 : 0.82)} at={0.25} mark={t.mark}>{t.title}</Head>
                {t.body && <P size={tall ? 42 : 38} color={theme.bubbleMuted} at={0.7} style={{ width: tw - 80 }}>{t.body}</P>}
              </div>
            </BigBubble>
          </div>
        </>
      );
      break;
    }
    // Only words, as large as they can be.
    case "say":
      content = column(
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: tall ? "center" : "flex-end", gap: 34, color: theme.fg, ...vars }}>
          <Head width={w} max={d.max ?? (tall ? 148 : 140)} lines={6} maxHeight={inner * 0.62} mark={t.mark}>{t.title}</Head>
          {t.body && <P size={tall ? 44 : 40} color={theme.muted} at={0.5}>{t.body}</P>}
        </div>,
      );
      break;
    case "big":
      content = column(
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 30, color: theme.fg, ...vars }}>
          <div style={{ color: hl }}><Head width={w} max={430} lines={1} maxHeight={inner * 0.42}>{t.big ?? ""}</Head></div>
          <Head width={w} max={d.max ?? 88} lines={3} at={0.3} maxHeight={inner * 0.3}>{t.title}</Head>
          {t.body && <P size={tall ? 42 : 38} color={theme.muted} at={0.6}>{t.body}</P>}
        </div>,
      );
      break;
    case "thread":
      content = column(<>{head(headMax)}<Fit flow width={w} align={tall ? "top" : "center"} max={tall ? 1.4 : 1.34}><Thread msgs={t.msgs ?? []} theme={theme} at={at} step={d.step} times={d.times} size={tall ? 40 : 36} /></Fit></>);
      break;
    case "rows":
      content = column(<>{head(headMax)}<Fit flow width={w} align="top" max={tall ? 1.4 : 1.34}><Rows rows={t.rows ?? []} theme={theme} kind={d.marks} at={at} step={d.step ?? 0.8} size={tall ? 44 : 41} /></Fit></>);
      break;
    case "compare":
      content = column(<>{head(headMax)}<Fit flow width={w} align={tall ? "top" : "center"} max={tall ? 1.4 : 1.34}><Compare a={t.a!} b={t.b!} theme={theme} at={at} neutral={d.neutral} size={tall ? 40 : 37} /></Fit></>);
      break;
    case "ring":
      content = column(<>{head(headMax)}<Fit width={760} max={1.15}><Ring left={d.left ?? 24} from={d.from ?? 24} label={t.ring!.label} sub={t.ring!.sub} theme={theme} at={at} size={760} /></Fit></>);
      break;
    case "template":
      content = column(<>{head(headMax)}<Fit flow width={w} align={tall ? "top" : "center"} max={tall ? 1.4 : 1.34}><TemplateCard t={t.template!} theme={theme} at={at} size={tall ? 43 : 39} /></Fit></>);
      break;
    case "facts":
      content = column(<>{head(headMax)}<Fit flow width={w} align={tall ? "top" : "center"} max={tall ? 1.4 : 1.34}><Facts title={t.card!.title} chip={t.card!.chip} button={t.card!.button} rows={(t.rows ?? []) as (Row & { v: string })[]} theme={theme} at={at} step={d.step} size={tall ? 43 : 39} /></Fit></>);
      break;
    case "flow":
      content = column(<>{head(headMax)}<Fit flow width={w} max={tall ? 1.4 : 1.34} align={tall ? "top" : "center"}><Flow nodes={t.nodes ?? []} theme={theme} at={at} step={d.step} size={tall ? 42 : 39} /></Fit></>);
      break;
    case "dots":
      content = column(<>{head(headMax)}<Fit width={24 * 38} max={1}><Dots cols={24} rows={wide ? 11 : 16} every={d.every ?? 14} lit={d.lit} theme={theme} at={0.1} outAt={at + 0.6} /></Fit></>);
      break;
    case "day":
      content = column(<>{head(headMax)}<Fit flow width={w} align="top" max={tall ? 1.4 : 1.34}><Day items={t.day ?? []} theme={theme} at={at} step={d.step} size={tall ? 40 : 36} /></Fit></>);
      break;
    case "inbox":
      content = column(<>{head(headMax)}<Fit flow width={w} align="top" max={tall ? 1.1 : 1.14} min={0.52}><Inbox title={t.inbox!.title} empty={t.inbox!.empty} rows={t.inbox!.rows} theme={theme} at={at - 0.2} ownAt={d.step ?? at + 1.2} size={tall ? 40 : 37} /></Fit></>);
      break;
    case "table":
      content = column(<>{head(headMax)}<Fit flow width={w} max={tall ? 1.4 : 1.34}><Table t={t.table!} theme={theme} /></Fit></>);
      break;
    // The real app in a phone that stands on the lower edge.
    case "phone": {
      const h = head(headMax, 3, 0.3);
      content = (
        <>
          {column(<>{h}<Fit width={640} bleed max={kind === "reel" ? 1.3 : tall ? 1.1 : 1}><Phone src={shotPath(lang, d.shot!)} width={640} at={at - 0.3} y={d.shift} /></Fit></>)}
        </>
      );
      break;
    }
    case "window":
      content = column(<>{head(headMax)}<Fit width={W * 1.18} bleed max={1}><div style={{ marginLeft: box.x0 * 1.05 }}><Window src={shotPath(lang, d.shot!)} width={W * 1.18} at={at - 0.3} /></div></Fit></>);
      break;
    case "cta":
      content = (
        <div style={{ position: "absolute", left: box.x0, width: w, top: box.y0, height: inner, display: "flex", flexDirection: "column", justifyContent: "center", gap: wide ? 34 : 46, color: theme.fg, ...vars }}>
          <Rise at={0} origin="0% 100%"><Mark size={wide ? 120 : 156} fill={theme.mark} ink={theme.markLetter} dotFill={theme.markDot} /></Rise>
          <Head width={w} max={d.max ?? (wide ? 96 : 116)} lines={4} maxHeight={inner * 0.45} at={0.15} mark={t.mark}>{t.title}</Head>
          {t.body && <P size={wide ? 34 : 41} color={theme.muted} at={0.5}>{t.body}</P>}
          {t.url && <Rise at={0.8} style={{ alignSelf: "flex-start", background: theme.name === "indigo" ? "#fff" : theme.name === "night" ? c.mint : theme.accent, color: theme.name === "indigo" ? c.indigoD : theme.name === "night" ? c.night : "#fff", font: `700 ${wide ? 36 : 42}px/1 ${font.head}`, letterSpacing: "-0.01em", padding: "30px 42px", borderRadius: 26 }}>{t.url}</Rise>}
        </div>
      );
      break;
  }
  const foot = tall && !["phone", "window", "bubble"].includes(d.layout);
  void still; void H;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {ground && <Ground theme={theme} />}
      {foot && kind !== "story" && <Foot theme={theme} y={box.y1 + 90} />}
      {content}
    </AbsoluteFill>
  );
};
