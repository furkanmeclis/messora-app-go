import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";

const jakarta = loadJakarta("normal", { weights: ["800"], subsets: ["latin", "latin-ext"] });
const inter = loadInter("normal", { weights: ["600"], subsets: ["latin", "latin-ext"] });

/** Brand tokens, as in apps/mobile/src/design/tokens.ts. */
const NIGHT = "#0B1220";
const BRIGHT = "#5B6BF0";
const MINT = "#2DD4A7";

export type Lang = "tr" | "en";
export type Format = "header" | "search";

export type StoreHeaderProps = {
  lang: Lang;
  format: Format;
};

/** Canvas size and Apple's art safe area (x, y, w, h) per placement. */
export const FORMATS: Record<
  Format,
  { width: number; height: number; safe: [number, number, number, number] }
> = {
  header: { width: 3840, height: 1646, safe: [1097, 493, 1646, 661] },
  search: { width: 3840, height: 2560, safe: [836, 765, 2168, 1030] },
};

const TAGLINE: Record<Lang, [string, string]> = {
  tr: ["Müşteri sohbetleri", "tek kutuda."],
  en: ["Every customer chat,", "one inbox."],
};

/** Screens each phone cycles through (files in public/screens). */
const LEFT_INNER = ["01-inbox", "03-campaigns", "07-contacts"];
const RIGHT_INNER = ["02-chat", "06-assistant", "08-notifications"];
const LEFT_OUTER = "03-campaigns";
const RIGHT_OUTER = "06-assistant";

const TAU = Math.PI * 2;
const PHONE_RATIO = 2868 / 1320;

const Mark: React.FC<{ size: number; pulse: number }> = ({ size, pulse }) => (
  <svg viewBox="0 0 64 64" width={size} height={size}>
    <path
      d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z"
      fill={BRIGHT}
    />
    <path
      d="M19 39V24a5 5 0 0 1 10 0v15M29 24a5 5 0 0 1 10 0v15M39 24a5 5 0 0 1 6-4.9"
      fill="none"
      stroke="#fff"
      strokeWidth={4.5}
      strokeLinecap="round"
    />
    <circle cx={47} cy={17} r={4 * pulse} fill={MINT} />
  </svg>
);

/** A phone that slides through `screens`, one every `hold` frames. */
const Phone: React.FC<{
  x: number;
  y: number;
  width: number;
  rotate: number;
  lang: Lang;
  screens: string[];
  hold: number;
  dim: number;
  shadow: number;
}> = ({ x, y, width, rotate, lang, screens, hold, dim, shadow }) => {
  const frame = useCurrentFrame();
  const bezel = width * 0.03;
  const radius = width * 0.12;
  const sw = width - 2 * bezel;
  const sh = sw * PHONE_RATIO;
  const fade = Math.round(hold * 0.18);
  const slot = Math.floor(frame / hold) % screens.length;
  const within = frame % hold;
  const next = (slot + 1) % screens.length;
  const t = interpolate(within, [hold - fade, hold], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const islandW = sw * 0.285;
  const islandH = sw * 0.087;
  const img = (key: string, offset: number) => (
    <Img
      src={staticFile(`screens/${lang}-${key}.jpg`)}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: sw,
        height: sh,
        transform: `translateY(${offset}px)`,
      }}
    />
  );
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        height: sh + 2 * bezel,
        borderRadius: radius + bezel,
        background: "#0E0F13",
        overflow: "hidden",
        transform: `rotate(${rotate}deg)`,
        filter: `brightness(${dim})`,
        boxShadow: `0 ${shadow}px ${shadow * 2.3}px rgba(0,0,0,0.55), inset 0 0 0 ${width * 0.004}px #33363F`,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: bezel,
          top: bezel,
          width: sw,
          height: sh,
          borderRadius: radius,
          overflow: "hidden",
          background: "#fff",
        }}
      >
        {img(screens[slot], -t * sh * 0.25)}
        {screens.length > 1 && t > 0 ? img(screens[next], (1 - t) * sh) : null}
      </div>
      <div
        style={{
          position: "absolute",
          left: bezel + (sw - islandW) / 2,
          top: bezel + sw * 0.034,
          width: islandW,
          height: islandH,
          borderRadius: islandH / 2,
          background: "#000",
        }}
      />
    </div>
  );
};

export const StoreHeader: React.FC<StoreHeaderProps> = ({ lang, format }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { width: W, height: H, safe } = FORMATS[format];
  const [sx, sy, sw, sh] = safe;
  // Everything moves on a whole number of cycles over the duration, so the clip loops seamlessly.
  const phase = (frame / durationInFrames) * TAU;

  const side = sx;
  const pw = Math.min(side * (format === "search" ? 0.98 : 0.8), (H * 0.92) / 2.173);
  const ph = pw * 2.173;
  const hold = durationInFrames / 3;
  const float = (k: number) => Math.sin(phase + k) * H * 0.012;

  const leftInnerX = sx - side * 0.06 - pw;
  const rightInnerX = sx + sw + side * 0.06;
  const innerY = (H - ph) / 2 + ph * 0.1;
  const outerY = (H - ph) / 2 - ph * 0.06;

  // Mint wave: drifts one full period over the clip.
  const points: string[] = [];
  for (let x = -40; x <= W + 40; x += 16) {
    const y = H * (0.74 + 0.07 * Math.sin((TAU * x) / (W * 0.62) + 0.8 - phase));
    points.push(`${x.toFixed(0)} ${y.toFixed(0)}`);
  }

  const glow = 1 + 0.06 * Math.sin(phase);
  const pulse = 1 + 0.12 * Math.sin(phase * 3);

  const m = (sw * 0.78) / 4.9;
  const f = m * 0.92;
  const t = m * 0.27;
  const [l1, l2] = TAGLINE[lang];

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse ${sw * 1.5 * glow}px ${sh * 1.5 * glow}px at 50% 50%, #2A3AB0 0%, #18237A 38%, ${NIGHT} 78%)`,
        fontFamily: inter.fontFamily,
        overflow: "hidden",
      }}
    >
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(rgba(255,255,255,0.06) ${H * 0.0016}px, transparent ${H * 0.0018}px)`,
          backgroundSize: `${H * 0.03}px ${H * 0.03}px`,
        }}
      />
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        style={{ position: "absolute", left: 0, top: 0 }}
        fill="none"
      >
        <path
          d={`M ${points.join(" L ")}`}
          stroke={MINT}
          strokeOpacity={0.55}
          strokeWidth={H * 0.008}
          strokeLinecap="round"
        />
      </svg>

      <Phone x={leftInnerX - pw * 0.78} y={outerY + float(2)} width={pw} rotate={11} lang={lang} screens={[LEFT_OUTER]} hold={hold} dim={0.55} shadow={H * 0.03} />
      <Phone x={leftInnerX} y={innerY + float(0)} width={pw} rotate={6} lang={lang} screens={LEFT_INNER} hold={hold} dim={1} shadow={H * 0.03} />
      <Phone x={rightInnerX + pw * 0.78} y={outerY + float(3)} width={pw} rotate={-11} lang={lang} screens={[RIGHT_OUTER]} hold={hold} dim={0.55} shadow={H * 0.03} />
      <Phone x={rightInnerX} y={innerY + float(1)} width={pw} rotate={-6} lang={lang} screens={RIGHT_INNER} hold={hold} dim={1} shadow={H * 0.03} />

      <div
        style={{
          position: "absolute",
          left: sx,
          top: sy,
          width: sw,
          height: sh,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: m * 0.26 }}>
          <Mark size={m} pulse={pulse} />
          <span
            style={{
              fontFamily: jakarta.fontFamily,
              fontWeight: 800,
              fontSize: f,
              letterSpacing: -f * 0.035,
              color: "#fff",
              lineHeight: 1,
              marginTop: -m * 0.08,
            }}
          >
            messora
          </span>
        </div>
        <div
          style={{
            marginTop: m * 0.3,
            fontSize: t,
            fontWeight: 600,
            letterSpacing: -t * 0.01,
            color: "#C9D0FF",
            whiteSpace: "nowrap",
          }}
        >
          {l1} <span style={{ color: MINT }}>{l2}</span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
