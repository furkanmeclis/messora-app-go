import { Megaphone, ShieldBan, ShieldCheck, Users } from "lucide-react";
import React, { useMemo } from "react";
import { AbsoluteFill, random, useCurrentFrame } from "remotion";
import { DOTS, FIRST_DOT, PORTRAIT } from "../geometry";
import type { Localized } from "../i18n";
import { inOut, inward, mix, mixColor, out, ramp, soft } from "../motion";
import { Headline, Line, useHeadline } from "../text";
import { font, panel, site, tones } from "../theme";
import { T } from "../timeline";
import { Avatar, Button, cardShadow, Pointer } from "../ui";
import { useLockup } from "./Closing";

/** The website's sample campaign: 1,200 people, 85 of them opted out. */
const AUDIENCE = DOTS.columns * DOTS.rows;
const OPTED_OUT = 85;

const centre = (column: number, row: number) => ({
  x: DOTS.x + (column + 0.5) * DOTS.cell,
  y: DOTS.y + (row + 0.5) * DOTS.cell,
});

const useDots = () =>
  useMemo(() => {
    const first = centre(FIRST_DOT.column, FIRST_DOT.row);
    const dots = Array.from({ length: AUDIENCE }, (_, i) => {
      const column = i % DOTS.columns;
      const row = Math.floor(i / DOTS.columns);
      const { x, y } = centre(column, row);
      return {
        i,
        x,
        y,
        first: column === FIRST_DOT.column && row === FIRST_DOT.row,
        distance: Math.hypot(x - first.x, y - first.y),
        chance: random(`dot-${i}`),
      };
    });
    const refused = new Set(
      dots
        .filter((d) => !d.first)
        .sort((a, b) => a.chance - b.chance)
        .slice(0, OPTED_OUT)
        .map((d) => d.i),
    );
    return dots.map((d) => ({ ...d, refused: refused.has(d.i) }));
  }, []);

/** Everyone in the audience as a dot; the portrait of the first customer is one of them. */
const Audience: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const dots = useDots();
  const { dot: target } = useLockup();
  const first = centre(FIRST_DOT.column, FIRST_DOT.row);
  const fly = ramp(frame, T.detach, 24, inOut);
  const size = mix(PORTRAIT.size, DOTS.radius * 2, fly);
  return (
    <>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {frame >= T.detach + 23 &&
          dots.map((d) => {
            const bloom = d.first ? 1 : ramp(frame, T.dots + d.distance * 0.034, 16);
            if (bloom === 0) return null;
            const out85 = d.refused ? ramp(frame, T.optedOut + d.chance * 90, 10, soft) : 0;
            const fade = d.refused ? ramp(frame, T.optedOut + 12 + d.chance * 90, 18, soft) : 0;
            const sent = d.refused ? 0 : ramp(frame, T.start + 2 + (1016 - d.x) * 0.022, 9, soft);
            const go = ramp(frame, T.converge + d.chance * 7 + (d.distance / 560) * 6, 24, inward);
            const base = mixColor(site.indigoBright, site.coral, out85);
            const fill = d.refused ? mixColor(base, "#37446b", fade) : mixColor(base, site.mint, sent);
            const gone = d.refused ? ramp(frame, T.converge, 14, soft) : 0;
            const pull = d.refused ? 0 : go;
            if (pull === 1 || gone === 1) return null;
            return (
              <circle
                key={d.i}
                cx={mix(d.x, target.x, pull)}
                cy={mix(d.y, target.y, pull) - Math.sin(Math.PI * pull) * 46 * (d.chance - 0.35)}
                r={DOTS.radius * bloom * (1 - 0.28 * fade) * (1 - 0.35 * pull)}
                fill={fill}
                opacity={1 - gone}
              />
            );
          })}
      </svg>
      {fly < 1 && (
        <Avatar
          name={l.t.people.customers[0]}
          tone={0}
          size={size}
          initialsOpacity={1 - ramp(frame, T.detach + 4, 12, soft)}
          style={{
            position: "absolute",
            left: mix(PORTRAIT.x, first.x - DOTS.radius, fly),
            top: mix(PORTRAIT.y, first.y - DOTS.radius, fly),
            backgroundColor: mixColor(tones[0].bg, site.indigoBright, ramp(frame, T.detach + 6, 16, soft)),
          }}
        />
      )}
    </>
  );
};

const Row: React.FC<{
  readonly from: number;
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly value: string;
  readonly strong?: boolean;
}> = ({ from, icon, label, value, strong = false }) => {
  const frame = useCurrentFrame();
  const p = ramp(frame, from, 20);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        height: 74,
        borderTop: `1.5px solid ${mixColor(panel.card, "#e2e3ea", p)}`,
        fontFamily: font.body,
        fontSize: 24,
        color: strong ? panel.foreground : panel.mutedForeground,
        fontWeight: strong ? 600 : 400,
      }}
    >
      <span style={{ display: "flex", opacity: p }}>{icon}</span>
      <Line style={{ flex: 1, opacity: p, translate: `${(1 - p) * 14}px 0px` }}>{label}</Line>
      <span
        style={{
          fontWeight: 600,
          fontSize: 28,
          color: panel.foreground,
          fontVariantNumeric: "tabular-nums",
          opacity: p,
        }}
      >
        {value}
      </span>
    </div>
  );
};

/** What the panel shows before a campaign starts: recipients, opt-outs and Meta's fee. */
const ReviewCard: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const { ui, fee } = l.t;
  const enter = ramp(frame, T.card, 30);
  const leave = ramp(frame, T.converge - 2, 20, soft);
  const count = (from: number, to: number, value: number) =>
    l.number(Math.round(value * ramp(frame, from, to, out)));
  const feeIn = ramp(frame, T.fee, 22);
  const press = ramp(frame, T.start - 3, 4, soft) * (1 - ramp(frame, T.start + 2, 8, soft));
  const move = ramp(frame, T.start - 34, 28, inOut);
  const width = 712;
  const height = 672;
  return (
    <div
      style={{
        position: "absolute",
        left: 1088,
        top: DOTS.y,
        width,
        height,
        opacity: ramp(frame, T.card, 14, soft) * (1 - leave),
        translate: `${(1 - enter) * 90 + leave * 40}px 0px`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          boxSizing: "border-box",
          borderRadius: 30,
          padding: "30px 36px 34px",
          backgroundColor: panel.card,
          boxShadow: cardShadow,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 26 }}>
          <span
            style={{
              width: 62,
              height: 62,
              borderRadius: 17,
              display: "grid",
              placeItems: "center",
              backgroundColor: panel.sidebarAccent,
              color: panel.sidebarAccentForeground,
              flex: "none",
            }}
          >
            <Megaphone size={29} strokeWidth={2} />
          </span>
          <div style={{ minWidth: 0 }}>
            <Line style={{ fontFamily: font.body, fontWeight: 600, fontSize: 30, letterSpacing: "-0.015em", color: panel.foreground }}>
              {ui.campaign}
            </Line>
            <Line style={{ fontFamily: font.body, fontSize: 22, color: panel.mutedForeground }}>
              {ui.recipientsTitle}
            </Line>
          </div>
        </div>
        <Row
          from={T.audience}
          icon={<Users size={27} strokeWidth={1.9} />}
          label={ui.audience}
          value={count(T.audience, 28, AUDIENCE)}
        />
        <Row
          from={T.optedOut}
          icon={<ShieldBan size={27} strokeWidth={1.9} color={panel.destructive} />}
          label={ui.optedOut}
          value={count(T.optedOut, 20, OPTED_OUT)}
        />
        <Row
          from={T.willReceive}
          icon={<ShieldCheck size={27} strokeWidth={1.9} color={panel.success} />}
          label={ui.willReceive}
          value={l.number(AUDIENCE - OPTED_OUT)}
          strong
        />
        <div style={{ borderTop: `1.5px solid ${mixColor(panel.card, "#e2e3ea", feeIn)}`, paddingTop: 22 }}>
          <Line style={{ fontFamily: font.body, fontSize: 24, color: panel.mutedForeground, opacity: feeIn }}>
            {ui.fee}
          </Line>
          <Line
            style={{
              fontFamily: font.head,
              fontWeight: 800,
              fontSize: 82,
              lineHeight: 1.16,
              letterSpacing: "-0.035em",
              color: panel.foreground,
              fontVariantNumeric: "tabular-nums",
              opacity: feeIn,
            }}
          >
            {l.money(fee * ramp(frame, T.fee, 24, out))}
          </Line>
        </div>
        <Button size={26} pressed={press} style={{ marginTop: "auto", height: 72, borderRadius: 18 }}>
          {ui.start}
        </Button>
      </div>
      <Pointer
        x={mix(width - 60, width / 2 + 128, move)}
        y={mix(height + 60, height - 66, move)}
        press={press}
        opacity={ramp(frame, T.start - 34, 10, soft) * (1 - ramp(frame, T.start + 10, 8, soft))}
      />
    </div>
  );
};

export const Campaign: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const title = useHeadline(l.t.headlines.campaign, 1680, 88, 1);
  if (frame < T.detach || frame > T.mark + 12) return null;
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 120, top: 104, height: 120, display: "flex", alignItems: "center" }}>
        <Headline setting={title} from={T.campaignTitle} until={T.converge - 4} />
      </div>
      <Audience l={l} />
      <ReviewCard l={l} />
    </AbsoluteFill>
  );
};
