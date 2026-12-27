import { AlarmClock, ArrowDown, Ban, Check, Clock, HandHelping, MessageCircle, NotebookPen, Smile, Sparkles, Tag, UserRound, X, Zap, type LucideIcon } from "lucide-react";
import React from "react";
import { Img, staticFile } from "remotion";
import { Rise, useAnim } from "./anim";
import { Mark } from "./Mark";
import { c, font, type Theme } from "./theme";

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** The grounds of the website: the lit night, plain fog, solid indigo, mint and coral. */
export const Ground: React.FC<{ readonly theme: Theme }> = ({ theme }) => (
  <div style={{ position: "absolute", inset: 0, backgroundColor: theme.bg }}>
    {theme.name === "night" && (
      <>
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(80% 46% at 50% -6%, rgba(91,107,240,.36), transparent 72%), radial-gradient(60% 34% at 100% 104%, rgba(45,212,167,.10), transparent 72%)" }} />
        <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px)", backgroundSize: "90px 90px", maskImage: "radial-gradient(120% 70% at 50% 0%, #000 25%, transparent 85%)" }} />
        <div style={{ position: "absolute", inset: 0, backgroundImage: NOISE, opacity: 0.03 }} />
      </>
    )}
    {theme.name === "indigo" && <div style={{ position: "absolute", inset: 0, background: "radial-gradient(90% 60% at 85% 0%, rgba(91,107,240,.75), transparent 70%)" }} />}
  </div>
);

export const Logo: React.FC<{ readonly theme: Theme; readonly size?: number; readonly word?: boolean; readonly style?: React.CSSProperties }> = ({ theme, size = 44, word = true, style }) => (
  <div style={{ display: "flex", alignItems: "center", gap: size * 0.3, ...style }}>
    <Mark size={size} fill={theme.mark} ink={theme.markLetter} dotFill={theme.markDot} />
    {word && <span style={{ fontFamily: font.head, fontWeight: 800, fontSize: size * 0.72, letterSpacing: "-0.035em", color: theme.fg, lineHeight: 1 }}>messora</span>}
  </div>
);

/** The bubble of the logo, stretched to any size: three round corners and a tail at the lower left. */
export const bubblePath = (w: number, h: number, r: number, tail: number) =>
  `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${tail * 1.75}L${tail * 0.55} ${h + tail * 0.9}V${h - tail * 0.02}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;

export const BigBubble: React.FC<{ readonly w: number; readonly h: number; readonly fill: string; readonly tail?: number; readonly r?: number; readonly at?: number; readonly flip?: boolean; readonly children?: React.ReactNode; readonly style?: React.CSSProperties; readonly shadow?: boolean }> = ({ w, h, fill, tail = 84, r = 84, at = 0, flip, children, style, shadow }) => {
  const p = useAnim()(at, 0.7);
  return (
    <div style={{ position: "relative", width: w, height: h, transform: `scale(${0.8 + 0.2 * p})`, opacity: Math.min(1, p * 2), transformOrigin: flip ? "100% 100%" : "0% 100%", ...style }}>
      <svg width={w} height={h + tail} viewBox={`0 0 ${w} ${h + tail}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", transform: flip ? "scaleX(-1)" : undefined, filter: shadow ? "drop-shadow(0 30px 50px rgba(11,18,32,.16))" : undefined }}>
        <path d={bubblePath(w, h, r, tail)} fill={fill} />
      </svg>
      <div style={{ position: "relative", height: "100%" }}>{children}</div>
    </div>
  );
};

const tones = [
  { bg: "#fde2e7", fg: "#be123c" }, { bg: "#d9f0fd", fg: "#0369a1" }, { bg: "#e4e7f0", fg: "#4a5468" },
  { bg: "#fdecd0", fg: "#b45309" }, { bg: "#d6f3e6", fg: "#047857" }, { bg: "#e4e0fd", fg: "#4c3bb5" },
];
export const Avatar: React.FC<{ readonly name: string; readonly tone: number; readonly size: number }> = ({ name, tone, size }) => {
  const t = tones[tone % tones.length]!;
  const words = name.split(/\s+/);
  return <div style={{ width: size, height: size, borderRadius: "50%", display: "grid", placeItems: "center", background: t.bg, color: t.fg, font: `600 ${size * 0.38}px/1 ${font.body}`, flex: "none" }}>{/^[+\d]/.test(name) ? "#" : words.map((w) => w[0]).join("").slice(0, 2)}</div>;
};

/* ── Conversation ─────────────────────────────────────────────── */

/** One line of a conversation: who says it, what, and a small label above (AI, a name, a time). */
export interface Msg { from: "in" | "out" | "ai" | "note" | "sys" | "time"; text: string; label?: string }

const withVars = (text: string, colour: string, bg: string) =>
  text.split(/(\{\{[^}]+\}\}|\[[^\]]+\])/g).map((part, i) =>
    /^(\{\{|\[)/.test(part) ? <span key={i} style={{ background: bg, color: colour, borderRadius: "0.3em", padding: "0.04em 0.28em", fontWeight: 600, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>{part}</span> : part);

export const Thread: React.FC<{ readonly msgs: readonly Msg[]; readonly theme: Theme; readonly at?: number; readonly step?: number; readonly size?: number; readonly times?: readonly number[] }> = ({ msgs, theme, at = 0.4, step = 0.9, size = 36, times }) => {
  const night = theme.name === "night";
  const inBg = night ? "#1F2B47" : "#fff";
  const inFg = night ? c.onDark : c.ink;
  const outBg = theme.name === "indigo" ? c.night : theme.name === "mint" || theme.name === "coral" ? c.night : c.indigo;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: size * 0.55, font: `400 ${size}px/1.36 ${font.body}` }}>
      {msgs.map((m, i) => {
        const when = times?.[i] ?? at + i * step;
        if (m.from === "time") return <Rise key={i} at={when} by={0} style={{ alignSelf: "center", color: theme.muted, fontSize: size * 0.72, fontWeight: 600, padding: `${size * 0.1}px 0` }}>{m.text}</Rise>;
        if (m.from === "sys") return (
          <Rise key={i} at={when} by={14} style={{ alignSelf: "center", display: "flex", alignItems: "center", gap: 12, fontSize: size * 0.76, fontWeight: 600, color: night ? "#FFC2B0" : c.coralInk, background: night ? "rgba(255,122,89,.16)" : c.coralSoft, borderRadius: 999, padding: `${size * 0.26}px ${size * 0.62}px` }}>
            <HandHelping size={size * 0.85} strokeWidth={2.2} />{m.text}
          </Rise>
        );
        if (m.from === "note") return (
          <Rise key={i} at={when} style={{ alignSelf: "stretch", display: "flex", gap: 16, alignItems: "flex-start", fontSize: size * 0.86, color: night ? "#FFE08A" : "#7A4B00", background: night ? "#2B2A2C" : "#FFF6DA", border: `2px solid ${night ? "rgba(255,214,102,.3)" : "#F3E0A6"}`, borderRadius: size * 0.6, padding: `${size * 0.5}px ${size * 0.65}px` }}>
            <NotebookPen size={size * 0.95} strokeWidth={2} style={{ flex: "none", marginTop: size * 0.1 }} />
            <span>{m.label && <b style={{ fontWeight: 600 }}>{m.label} </b>}{m.text}</span>
          </Rise>
        );
        const mine = m.from !== "in";
        return (
          <Rise key={i} at={when} origin={mine ? "100% 100%" : "0% 100%"} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "84%", background: mine ? outBg : inBg, color: mine ? "#fff" : inFg, borderRadius: size * 0.72, [mine ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: size * 0.16, padding: `${size * 0.52}px ${size * 0.74}px`, boxShadow: night ? undefined : "0 2px 4px rgba(11,18,32,.05), 0 14px 30px -14px rgba(11,18,32,.25)" }}>
            {m.label && (
              <div style={{ display: "flex", alignItems: "center", gap: 9, fontSize: size * 0.68, fontWeight: 600, marginBottom: size * 0.12, color: m.from === "ai" ? c.mint : mine ? c.indigo200 : theme.name === "night" ? c.mutedD : c.muted }}>
                {m.from === "ai" && <Sparkles size={size * 0.68} strokeWidth={2.4} />}{m.label}
              </div>
            )}
            <span style={{ display: "block", whiteSpace: "pre-line", textWrap: "pretty" }}>{withVars(m.text, mine ? "#fff" : c.indigo, mine ? "rgba(255,255,255,.2)" : c.indigoSoft)}</span>
          </Rise>
        );
      })}
    </div>
  );
};

/* ── Lists and cards ──────────────────────────────────────────── */

export interface Row { t: string; d?: string; ok?: boolean }

export const Rows: React.FC<{ readonly rows: readonly Row[]; readonly theme: Theme; readonly kind?: "number" | "check" | "mixed" | "none"; readonly size?: number; readonly at?: number; readonly step?: number }> = ({ rows, theme, kind = "number", size = 40, at = 0.5, step = 0.7 }) => (
  <div style={{ display: "flex", flexDirection: "column", fontFamily: font.body }}>
    {rows.map((r, i) => {
      const bad = r.ok === false;
      return (
        <Rise key={i} at={at + i * step} style={{ display: "flex", gap: size * 0.75, alignItems: "flex-start", padding: `${size * 0.62}px 0`, borderTop: i ? `2px solid ${theme.dark ? "rgba(255,255,255,.16)" : "rgba(11,18,32,.13)"}` : undefined }}>
          {kind !== "none" && (
            <span style={{ width: size * 1.5, height: size * 1.5, flex: "none", borderRadius: `${size * 0.48}px ${size * 0.48}px ${size * 0.48}px ${size * 0.12}px`, background: bad ? (theme.dark ? "rgba(255,122,89,.22)" : c.coralSoft) : theme.accent, color: bad ? (theme.dark ? "#FFB49F" : c.coralInk) : theme.accent === c.mint ? c.night : "#fff", display: "grid", placeItems: "center", font: `800 ${size * 0.82}px/1 ${font.head}` }}>
              {kind === "number" ? i + 1 : bad ? <X size={size * 0.9} strokeWidth={3} /> : <Check size={size * 0.9} strokeWidth={3} />}
            </span>
          )}
          <div style={{ paddingTop: size * 0.08 }}>
            <div style={{ font: `700 ${size}px/1.28 ${font.head}`, letterSpacing: "-0.018em", color: theme.fg, textWrap: "balance" }}>{r.t}</div>
            {r.d && <div style={{ fontSize: size * 0.8, lineHeight: 1.42, color: theme.muted, marginTop: size * 0.18, textWrap: "pretty" }}>{r.d}</div>}
          </div>
        </Rise>
      );
    })}
  </div>
);

/** Two versions of the same thing, one above the other. */
export const Compare: React.FC<{ readonly a: { label: string; text: string; note?: string }; readonly b: { label: string; text: string; note?: string }; readonly theme: Theme; readonly at?: number; readonly size?: number; readonly neutral?: boolean }> = ({ a, b, theme, at = 0.4, size = 36, neutral }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: size * 0.8 }}>
    {[a, b].map((x, i) => {
      const good = i === 1;
      return (
        <Rise key={i} at={at + i * 1.3} style={{ background: theme.card, color: theme.cardFg, borderRadius: size, borderBottomLeftRadius: size * 0.2, padding: `${size * 0.85}px ${size}px`, boxShadow: theme.dark ? undefined : "0 2px 4px rgba(11,18,32,.04), 0 24px 50px -22px rgba(11,18,32,.24)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, font: `700 ${size * 0.8}px/1.2 ${font.head}`, color: neutral ? theme.cardMuted : good ? (theme.dark && theme.name === "night" ? c.mint : c.mintInk) : theme.name === "night" ? "#FFB49F" : c.coralInk, marginBottom: size * 0.42 }}>
            {!neutral && (good ? <Check size={size * 0.95} strokeWidth={3} /> : <X size={size * 0.95} strokeWidth={3} />)}{x.label}
          </div>
          <div style={{ font: `400 ${size}px/1.42 ${font.body}`, whiteSpace: "pre-line" }}>{withVars(x.text, theme.name === "night" ? "#D4D9FF" : c.indigo, theme.name === "night" ? "rgba(91,107,240,.32)" : c.indigoSoft)}</div>
          {x.note && <div style={{ font: `400 ${size * 0.8}px/1.4 ${font.body}`, color: theme.cardMuted, marginTop: size * 0.45 }}>{x.note}</div>}
        </Rise>
      );
    })}
  </div>
);

/** A template as the panel previews it: title row, text with its variables, footer, buttons. */
export const TemplateCard: React.FC<{ readonly t: { name?: string; tag?: string; text: string; footer?: string; buttons?: readonly string[] }; readonly theme: Theme; readonly at?: number; readonly size?: number }> = ({ t, theme, at = 0.5, size = 38 }) => {
  const anim = useAnim();
  return (
    <div>
      {(t.name || t.tag) && (
        <Rise at={at} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, marginBottom: size * 0.6, fontFamily: font.body, fontSize: size * 0.78 }}>
          <span style={{ color: theme.muted, fontWeight: 600 }}>{t.name}</span>
          {t.tag && <span style={{ background: theme.accent, color: theme.accent === c.mint ? c.night : "#fff", borderRadius: 999, padding: `${size * 0.2}px ${size * 0.55}px`, fontWeight: 600 }}>{t.tag}</span>}
        </Rise>
      )}
      <Rise at={at + 0.2} origin="0% 100%" style={{ background: "#fff", color: c.ink, borderRadius: size, borderBottomLeftRadius: size * 0.2, boxShadow: "0 3px 6px rgba(11,18,32,.06), 0 40px 80px -34px rgba(11,18,32,.5)", overflow: "hidden" }}>
        <div style={{ padding: `${size * 1.05}px ${size * 1.15}px ${size * 0.95}px`, font: `400 ${size}px/1.5 ${font.body}` }}>
          <div style={{ whiteSpace: "pre-line", textWrap: "pretty" }}>{withVars(t.text, c.indigo, c.indigoSoft)}</div>
          {t.footer && <div style={{ color: c.muted, fontSize: size * 0.78, marginTop: size * 0.6 }}>{t.footer}</div>}
        </div>
        {t.buttons?.map((b, i) => <div key={b} style={{ borderTop: `2px solid ${c.line}`, padding: `${size * 0.66}px`, textAlign: "center", font: `600 ${size * 0.92}px/1.2 ${font.body}`, color: c.indigo, opacity: anim(at + 0.8 + i * 0.3) }}>{b}</div>)}
      </Rise>
    </div>
  );
};

/** Who gets a campaign and what it costs, as the panel's review step lists it. */
export const Facts: React.FC<{ readonly title: string; readonly chip?: string; readonly rows: readonly (Row & { v: string })[]; readonly button?: string; readonly theme: Theme; readonly at?: number; readonly step?: number; readonly size?: number }> = ({ title, chip, rows, button, theme, at = 0.5, step = 0.8, size = 38 }) => {
  const dark = theme.name === "night";
  return (
    <Rise at={at - 0.2} style={{ background: theme.card, color: theme.cardFg, borderRadius: size * 0.95, padding: size * 1.1, boxShadow: dark ? `inset 0 0 0 2px ${theme.cardLine}` : "0 3px 6px rgba(11,18,32,.05), 0 40px 80px -34px rgba(11,18,32,.42)", fontFamily: font.body }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, marginBottom: size * 0.5 }}>
        <span style={{ font: `700 ${size * 1.12}px/1.2 ${font.head}`, letterSpacing: "-0.02em" }}>{title}</span>
        {chip && <span style={{ background: dark ? "rgba(91,107,240,.32)" : c.indigoSoft, color: dark ? "#D4D9FF" : c.indigoD, borderRadius: 999, padding: `${size * 0.18}px ${size * 0.5}px`, fontWeight: 600, fontSize: size * 0.7, whiteSpace: "nowrap" }}>{chip}</span>}
      </div>
      {rows.map((r, i) => (
        <Rise key={i} at={at + 0.2 + i * step} by={20} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 28, padding: `${size * 0.56}px 0`, borderTop: `2px solid ${theme.cardLine}`, fontSize: size * 0.9 }}>
          <span style={{ color: r.ok === false ? (dark ? "#FFB49F" : c.coralInk) : theme.cardMuted, display: "flex", alignItems: "center", gap: 12, lineHeight: 1.3 }}>{r.ok === false && <Ban size={size * 0.85} strokeWidth={2.4} style={{ flex: "none" }} />}{r.t}</span>
          <span style={{ font: `800 ${size * 1.12}px/1.1 ${font.head}`, letterSpacing: "-0.02em", color: r.ok === false ? (dark ? "#FFB49F" : c.coralInk) : theme.cardFg, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{r.v}</span>
        </Rise>
      ))}
      {button && <Rise at={at + 0.4 + rows.length * step} by={16} style={{ marginTop: size * 0.7, textAlign: "center", background: dark ? c.indigoL : c.indigo, color: "#fff", borderRadius: size * 0.5, padding: size * 0.66, font: `700 ${size * 0.95}px/1.1 ${font.head}` }}>{button}</Rise>}
    </Rise>
  );
};

/* ── Drawings ─────────────────────────────────────────────────── */

/** The 24-hour window as a clock face: `left` hours remain. */
export const Ring: React.FC<{ readonly left: number; readonly label: string; readonly sub: string; readonly theme: Theme; readonly at?: number; readonly length?: number; readonly size?: number; readonly from?: number }> = ({ left, label, sub, theme, at = 0.4, length = 1.6, size = 700, from = 24 }) => {
  const p = useAnim()(at, length);
  const now = from + (left - from) * p;
  const R = size / 2 - 44;
  const len = 2 * Math.PI * R;
  const colour = now <= 4 ? c.coral : theme.accent;
  return (
    <div style={{ position: "relative", width: size, height: size, margin: "0 auto" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ position: "absolute" }}>
        <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke={theme.dark ? "rgba(255,255,255,.13)" : "rgba(11,18,32,.1)"} strokeWidth={58} />
        <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke={colour} strokeWidth={58} strokeLinecap="round" strokeDasharray={`${Math.max(0.001, (len * now) / 24)} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        {Array.from({ length: 24 }, (_, i) => <line key={i} x1={size / 2} y1={92 + 14} x2={size / 2} y2={92 + (i % 6 ? 24 : 40)} stroke={theme.muted} strokeWidth={i % 6 ? 3 : 6} opacity={0.55} transform={`rotate(${i * 15} ${size / 2} ${size / 2})`} />)}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: theme.fg }}>
        <div style={{ font: `800 ${size * 0.25}px/1 ${font.head}`, letterSpacing: "-0.045em", fontVariantNumeric: "tabular-nums" }}>{label.replace("{h}", String(Math.round(now)))}</div>
        <div style={{ font: `600 ${size * 0.05}px/1.3 ${font.body}`, color: theme.muted, marginTop: 10, maxWidth: size * 0.52, textAlign: "center" }}>{sub}</div>
      </div>
    </div>
  );
};

/** An audience as dots: a share of them is left out. */
export const Dots: React.FC<{ readonly cols: number; readonly rows: number; readonly every: number; readonly theme: Theme; readonly at?: number; readonly outAt?: number; readonly cell?: number; readonly lit?: number }> = ({ cols, rows, every, theme, at = 0.2, outAt = 1.4, cell = 38, lit }) => {
  const anim = useAnim();
  const off = anim(outAt, 0.8);
  return (
    <svg width={cols * cell} height={rows * cell} style={{ display: "block", margin: "0 auto" }}>
      {Array.from({ length: cols * rows }, (_, i) => {
        const x = i % cols, y = Math.floor(i / cols);
        const p = anim(at + (x + y) * 0.018, 0.4);
        const excluded = lit === undefined ? (i * 7919 + 13) % every === 0 : i >= lit;
        return <circle key={i} cx={x * cell + cell / 2} cy={y * cell + cell / 2} r={cell * 0.31 * p * (excluded && lit === undefined ? 1 + 0.35 * off : 1)} fill={excluded && off > 0.5 ? (lit === undefined ? c.coral : theme.dark ? "rgba(255,255,255,.2)" : "rgba(11,18,32,.16)") : theme.accent === c.mint ? c.mint : theme.accent} />;
      })}
    </svg>
  );
};

const icons: Record<string, LucideIcon> = { trigger: Zap, message: MessageCircle, tag: Tag, wait: Clock, person: UserRound, ai: Sparkles, alarm: AlarmClock, smile: Smile };
export interface Node { icon: string; k: string; t: string }
/** Steps of an automation, as the panel's canvas draws them. */
export const Flow: React.FC<{ readonly nodes: readonly Node[]; readonly theme: Theme; readonly at?: number; readonly step?: number; readonly size?: number }> = ({ nodes, theme, at = 0.4, step = 1, size = 38 }) => {
  const anim = useAnim();
  const colours = [c.indigo, "#0891B2", "#7C3AED", "#D97706", "#0E8A68"];
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      {nodes.map((n, i) => {
        const Icon = icons[n.icon] ?? MessageCircle;
        const p = anim(at + i * step - 0.35, 0.4);
        return (
          <React.Fragment key={i}>
            {i > 0 && <div style={{ height: size * 1.5, position: "relative", width: 6 }}><div style={{ position: "absolute", inset: 0, background: theme.dark ? "rgba(255,255,255,.4)" : "rgba(11,18,32,.3)", transform: `scaleY(${p})`, transformOrigin: "50% 0" }} /><ArrowDown size={size * 0.9} strokeWidth={3} color={theme.fg} style={{ position: "absolute", left: "50%", bottom: -size * 0.16, marginLeft: -size * 0.45, opacity: p }} /></div>}
            <Rise at={at + i * step} style={{ width: "100%", background: "#fff", color: c.ink, borderRadius: size * 0.8, borderLeft: `14px solid ${colours[i % colours.length]}`, padding: `${size * 0.72}px ${size * 0.85}px`, display: "flex", gap: size * 0.7, alignItems: "center", boxShadow: "0 3px 6px rgba(11,18,32,.06), 0 30px 60px -30px rgba(11,18,32,.45)" }}>
              <span style={{ width: size * 1.9, height: size * 1.9, borderRadius: size * 0.5, background: `${colours[i % colours.length]}1c`, color: colours[i % colours.length], display: "grid", placeItems: "center", flex: "none" }}><Icon size={size} strokeWidth={2.2} /></span>
              <span><span style={{ display: "block", font: `600 ${size * 0.68}px/1.3 ${font.body}`, color: c.muted }}>{n.k}</span><span style={{ display: "block", font: `700 ${size}px/1.3 ${font.head}`, letterSpacing: "-0.018em" }}>{n.t}</span></span>
            </Rise>
          </React.Fragment>
        );
      })}
    </div>
  );
};

/** A day with the messages sent in it. */
export const Day: React.FC<{ readonly items: readonly { time: string; t: string; who?: string }[]; readonly theme: Theme; readonly at?: number; readonly step?: number; readonly size?: number }> = ({ items, theme, at = 0.4, step = 0.9, size = 36 }) => (
  <div style={{ position: "relative" }}>
    <div style={{ position: "absolute", left: size * 3.95, top: size, bottom: size, width: 5, borderRadius: 3, background: theme.dark ? "rgba(255,255,255,.18)" : "rgba(11,18,32,.14)" }} />
    {items.map((x, i) => (
      <Rise key={i} at={at + i * step} style={{ display: "flex", gap: size * 0.8, alignItems: "flex-start", padding: `${size * 0.42}px 0` }}>
        <span style={{ width: size * 3, flex: "none", textAlign: "right", font: `800 ${size * 1.02}px/1.5 ${font.head}`, letterSpacing: "-0.02em", color: theme.fg, fontVariantNumeric: "tabular-nums", paddingTop: size * 0.42 }}>{x.time}</span>
        <span style={{ width: size * 0.62, height: size * 0.62, borderRadius: "50%", background: theme.accent, border: `6px solid ${theme.bg}`, boxSizing: "content-box", flex: "none", marginTop: size * 0.66, marginLeft: -size * 0.18, zIndex: 1 }} />
        <span style={{ background: theme.card, color: theme.cardFg, borderRadius: size * 0.7, borderTopLeftRadius: size * 0.16, padding: `${size * 0.52}px ${size * 0.7}px`, font: `400 ${size}px/1.38 ${font.body}`, flex: 1, boxShadow: theme.dark ? undefined : "0 14px 34px -18px rgba(11,18,32,.3)" }}>
          {x.who && <b style={{ display: "block", font: `600 ${size * 0.72}px/1.4 ${font.body}`, color: theme.cardMuted }}>{x.who}</b>}{x.t}
        </span>
      </Rise>
    ))}
  </div>
);

/** The shared inbox, reduced to who writes and who answers. */
export const Inbox: React.FC<{ readonly title: string; readonly rows: readonly { n: string; t: string; o?: string; ai?: boolean }[]; readonly theme: Theme; readonly at?: number; readonly ownAt?: number; readonly size?: number; readonly empty: string }> = ({ title, rows, theme, at = 0.3, ownAt = 1.6, size = 34, empty }) => {
  const anim = useAnim();
  return (
    <div style={{ background: "#fff", color: c.ink, borderRadius: size, overflow: "hidden", boxShadow: "0 3px 6px rgba(11,18,32,.06), 0 50px 100px -40px rgba(3,7,18,.6)", fontFamily: font.body }}>
      <div style={{ padding: `${size * 0.8}px ${size}px`, font: `700 ${size * 1.15}px/1 ${font.head}`, letterSpacing: "-0.02em", borderBottom: `2px solid ${c.line}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>{title}<span style={{ background: c.indigo, color: "#fff", borderRadius: 99, font: `600 ${size * 0.72}px/1 ${font.body}`, padding: `${size * 0.22}px ${size * 0.45}px` }}>{rows.length}</span></div>
      {rows.map((r, i) => {
        const o = anim(ownAt + i * 0.45, 0.35);
        const owned = o > 0.5 && r.o;
        return (
          <Rise key={i} at={at + i * 0.14} style={{ display: "flex", alignItems: "center", gap: size * 0.65, padding: `${size * 0.62}px ${size}px`, borderTop: i ? `2px solid ${c.line}` : undefined }}>
            <Avatar name={r.n} tone={i} size={size * 2.1} />
            <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", fontWeight: 600, fontSize: size * 0.95, lineHeight: 1.35 }}>{r.n}</b><span style={{ display: "block", color: c.muted, fontSize: size * 0.85, lineHeight: 1.35, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.t}</span></span>
            <span style={{ flex: "none", display: "inline-flex", gap: 7, alignItems: "center", borderRadius: 99, padding: `${size * 0.24}px ${size * 0.5}px`, fontWeight: 600, fontSize: size * 0.72, lineHeight: 1.2, background: !owned ? c.coralSoft : r.ai ? c.mint : c.indigoSoft, color: !owned ? c.coralInk : r.ai ? c.night : c.indigoD, transform: `scale(${r.o ? 1 + 0.12 * Math.sin(Math.PI * o) : 1})` }}>{owned && r.ai && <Sparkles size={size * 0.7} strokeWidth={2.4} />}{owned ? r.o : empty}</span>
          </Rise>
        );
      })}
    </div>
  );
};

/** A picture of the real panel or app (made-up records) in a phone. */
export const Phone: React.FC<{ readonly src: string; readonly width?: number; readonly ratio?: number; readonly at?: number; readonly y?: number }> = ({ src, width = 620, ratio = 844 / 390, at = 0.3, y = 0 }) => (
  <Rise at={at} by={120} style={{ width, margin: "0 auto", padding: width * 0.026, borderRadius: width * 0.135, background: "#05070D", boxShadow: "0 0 0 3px #2A3550, 0 70px 120px -40px rgba(3,7,18,.65)" }}>
    <div style={{ borderRadius: width * 0.112, overflow: "hidden", height: width * 0.948 * ratio, background: "#fff" }}><Img src={staticFile(src)} style={{ width: "100%", display: "block", transform: `translateY(${y}px)` }} /></div>
  </Rise>
);

/** A picture of the real panel in a browser window. */
export const Window: React.FC<{ readonly src: string; readonly width?: number; readonly at?: number; readonly url?: string }> = ({ src, width = 912, at = 0.3, url = "app.messora.tech" }) => (
  <Rise at={at} by={90} style={{ width, borderRadius: 26, overflow: "hidden", background: "#fff", boxShadow: "0 0 0 2px rgba(11,18,32,.08), 0 60px 110px -40px rgba(3,7,18,.6)" }}>
    <div style={{ height: 56, display: "flex", alignItems: "center", gap: 12, padding: "0 22px", background: "#EDF0F8", font: `600 22px/1 ${font.body}`, color: c.muted }}>{[0, 1, 2].map((i) => <i key={i} style={{ width: 16, height: 16, borderRadius: 9, background: "#C3CADB" }} />)}<span style={{ marginLeft: 14 }}>{url}</span></div>
    <Img src={staticFile(src)} style={{ width: "100%", display: "block" }} />
  </Rise>
);
