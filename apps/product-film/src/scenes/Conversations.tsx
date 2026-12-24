import {
  Activity,
  Bot,
  Inbox,
  BookUser,
  Megaphone,
  Search,
  SlidersHorizontal,
  Workflow,
  FileText,
} from "lucide-react";
import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { LIST, LIST_CARD, MARK_LOOP, PAN } from "../geometry";
import type { Localized } from "../i18n";
import { Mark } from "../Mark";
import { inOut, mix, mixColor, ramp, soft } from "../motion";
import { Headline, Line, textWidth, useHeadline } from "../text";
import { font, panel, site, tones } from "../theme";
import { T } from "../timeline";
import { AiBadge, Avatar, Button, cardShadow } from "../ui";
import { Thread } from "./Thread";

const TEXT = 34;
const BUBBLE_HEIGHT = 108;
const AVATAR_GAP = 88;

interface Pose {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Scale of the bubble's text and avatar. */
  k: number;
}

const blend = (a: Pose, b: Pose, p: number): Pose => ({
  x: mix(a.x, b.x, p),
  y: mix(a.y, b.y, p),
  width: mix(a.width, b.width, p),
  height: mix(a.height, b.height, p),
  k: mix(a.k, b.k, p),
});

/** Colours by distance: near bubbles are white, the others sink into the night. */
const NEAR = { bubble: "#ffffff", text: "#111b21", time: "#667781", avatar: 0 } as const;
const MIDDLE = { bubble: "#2c3a62", text: "#dbe1f6", time: "#97a3c8", avatar: 0.55 } as const;
const FAR = { bubble: "#1a2542", text: "#7f8cb3", time: "#5f6c93", avatar: 0.82 } as const;

/** Six rows of messages, three above and three below the headline; outer rows stand further back. */
const LANES = [
  { y: 66, k: 0.76, depth: FAR, shift: -70, drift: -0.5 },
  { y: 188, k: 0.88, depth: MIDDLE, shift: 90, drift: 0.42 },
  { y: 326, k: 1, depth: NEAR, shift: 0, drift: -0.3 },
  { y: 754, k: 1, depth: NEAR, shift: -50, drift: 0.3 },
  { y: 892, k: 0.88, depth: MIDDLE, shift: 70, drift: -0.42 },
  { y: 1014, k: 0.76, depth: FAR, shift: -60, drift: 0.5 },
] as const;

/** Which message stands where: c = conversation of the list, w = one of the crowd. */
const PLACES = [
  ["w0", "c3", "w1"],
  ["c1", "w2", "w3"],
  ["w4", "c0", "w5"],
  ["c2", "w6", "c5"],
  ["w7", "c4", "w8"],
  ["w9", "w10", "w11"],
] as const;

/** Order of arrival after the first message. */
const ORDER = ["c1", "w6", "c5", "w4", "w2", "c4", "c3", "w5", "c2", "w8", "w3", "w0", "w7", "w10", "w1", "w9", "w11"];

type Place = { pose: Pose; lane: number };

const useCrowd = (l: Localized) =>
  useMemo(() => {
    const texts: Record<string, string> = { c0: l.t.conversation.question };
    l.t.messages.list.forEach((text, i) => (texts[`c${i + 1}`] = text));
    l.t.messages.crowd.forEach((text, i) => (texts[`w${i}`] = text));
    const places: Record<string, Place> = {};
    PLACES.forEach((ids, lane) => {
      const { k, y, shift } = LANES[lane]!;
      const widths = ids.map((id) => textWidth(texts[id]!, TEXT) + 58);
      const gap = 84;
      const total =
        widths.reduce((sum, w) => sum + w + AVATAR_GAP, 0) * k + gap * (ids.length - 1);
      // Long languages make a row a little smaller rather than cutting it.
      const fit = Math.min(1, 1800 / total);
      const room = Math.max(0, (1860 - total * fit) / 2);
      let x = 960 - (total * fit) / 2 + Math.max(-room, Math.min(room, shift));
      ids.forEach((id, i) => {
        const s = k * fit;
        places[id] = {
          lane,
          pose: {
            x: x + AVATAR_GAP * s,
            y: y - (BUBBLE_HEIGHT * s) / 2,
            width: widths[i]! * s,
            height: BUBBLE_HEIGHT * s,
            k: s,
          },
        };
        x += (widths[i]! + AVATAR_GAP) * s + gap * fit;
      });
    });
    return { texts, places };
  }, [l]);

const arrival = (id: string) => {
  const i = ORDER.indexOf(id);
  // Every message comes a little sooner after the one before.
  return T.crowdStarts + Math.round(52 * Math.pow((i + 1) / ORDER.length, 0.72));
};

const drifted = ({ pose, lane }: Place, frame: number): Pose => ({
  ...pose,
  x: pose.x + LANES[lane]!.drift * (frame - 84),
});

const minuteOf = (id: string) => (id[0] === "c" ? -Number(id.slice(1)) : -Number(id.slice(1)) - 6);
const clock = (l: Localized, id: string) => {
  const total = 14 * 60 + 2 + minuteOf(id);
  return l.time(Math.floor(total / 60), total % 60);
};

const CrowdBubble: React.FC<{ l: Localized; id: string; text: string; place: Place }> = ({
  l,
  id,
  text,
  place,
}) => {
  const frame = useCurrentFrame();
  const enter = ramp(frame, arrival(id), 22);
  const index = Number(id.slice(1));
  const leave = ramp(frame, T.gather + (index % 6), 24, inOut);
  if (enter === 0 || leave === 1) return null;
  const pose = drifted(place, frame);
  const { k } = pose;
  const { depth } = LANES[place.lane]!;
  return (
    <div
      style={{
        position: "absolute",
        left: pose.x + (LIST_CARD.x + 200 - pose.x) * 0.45 * leave,
        top: pose.y + (540 - pose.y) * 0.45 * leave + (1 - enter) * 26,
        width: pose.width,
        height: pose.height,
        opacity: enter * (1 - ramp(frame, T.gather + (index % 6), 17, soft)),
        scale: String((0.94 + 0.06 * enter) * (1 - 0.4 * leave)),
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: `${6 * k}px ${22 * k}px ${22 * k}px ${22 * k}px`,
          backgroundColor: depth.bubble,
        }}
      />
      <Avatar
        name={l.t.people.crowd[index] ?? ""}
        tone={index + 2}
        size={68 * k}
        shade={depth.avatar}
        style={{ position: "absolute", left: -AVATAR_GAP * k, top: 0 }}
      />
      <BubbleText text={text} time={clock(l, id)} k={k} depth={depth} />
    </div>
  );
};

const BubbleText: React.FC<{
  text: string;
  time: string;
  k: number;
  depth: (typeof LANES)[number]["depth"];
}> = ({ text, time, k, depth }) => (
  <>
    <div
      style={{
        position: "absolute",
        left: 28 * k,
        top: 18 * k,
        fontFamily: font.body,
        fontSize: TEXT,
        lineHeight: "44px",
        whiteSpace: "nowrap",
        color: depth.text,
        transformOrigin: "0 0",
        scale: String(k),
      }}
    >
      {text}
    </div>
    <div
      style={{
        position: "absolute",
        right: 24 * k,
        bottom: 10 * k,
        fontFamily: font.body,
        fontSize: 20 * k,
        lineHeight: 1.2,
        color: depth.time,
      }}
    >
      {time}
    </div>
  </>
);

/** One conversation: a bubble in the crowd that becomes a row of the list. The first one starts as the mark. */
const Conversation: React.FC<{ l: Localized; index: number; text: string; place: Place }> = ({
  l,
  index,
  text,
  place,
}) => {
  const frame = useCurrentFrame();
  const id = `c${index}`;
  const first = index === 0;
  const { ui, people } = l.t;
  const name = people.customers[index] ?? "";
  const tone = tones[index % tones.length] ?? tones[0];

  const land = ramp(frame, T.gather + index * 3, 34, inOut);
  const row: Pose = {
    x: LIST.x + LIST.rail,
    y: LIST.y + LIST.header + index * LIST.row,
    width: LIST.width,
    height: LIST.row,
    k: 22 / TEXT,
  };

  const lane = drifted(place, frame);
  let from = lane;
  let white = 1;
  let words = 1;
  if (first) {
    const s = MARK_LOOP.size / 64;
    const mark: Pose = {
      x: MARK_LOOP.x + 4 * s,
      y: MARK_LOOP.y + 6 * s,
      width: 56 * s,
      height: 44 * s,
      k: 1.5,
    };
    const k = 1.5;
    const width = (textWidth(text, TEXT) + 58) * k;
    const big: Pose = {
      x: 960 - width / 2 + (AVATAR_GAP * k) / 2,
      y: 540 - (BUBBLE_HEIGHT * k) / 2,
      width,
      height: BUBBLE_HEIGHT * k,
      k,
    };
    white = ramp(frame, T.markOpens, 14, soft);
    words = ramp(frame, T.markOpens + 17, 12, soft);
    from = blend(blend(mark, big, ramp(frame, T.markOpens, 22, inOut)), lane, ramp(frame, T.firstRises, 26, inOut));
  }
  const pose = blend(from, row, land);
  const { k } = pose;

  const enter = first ? 1 : ramp(frame, arrival(id), 22);
  if (enter === 0) return null;
  const { depth } = LANES[place.lane]!;
  const ground = mixColor(depth.bubble, "#ffffff", ramp(land, 0.04, 0.3, soft));
  // In flight a bubble casts a shadow, so white stays readable on the white card.
  const lift = Math.min(1, land * 6) * (1 - ramp(frame, T.gather + index * 3 + 20, 14, soft));
  const corner = (bubble: number, card = 0) => mix(mix(31, bubble * k, white), card, land);

  const details = ramp(frame, T.gather + index * 3 + 22, 16, soft);
  const byAi = index === 0 || index === 3;
  const ownerAt = index === 0 ? T.inboxTitle - 2 : (T.owners[index - 1] ?? 0);
  const owned = ramp(frame, ownerAt, 16);
  const flash = byAi && first ? 0 : ramp(frame, ownerAt, 6, soft) * (1 - ramp(frame, ownerAt + 10, 30, soft));
  const selected = first ? ramp(frame, T.select, 8, soft) : 0;
  const owner = index % 2 === 1 ? people.agent : people.colleague;

  // The mint dot of the mark opens into the customer's portrait.
  const s = MARK_LOOP.size / 64;
  const portrait = first ? ramp(frame, T.markOpens, 22, inOut) : 1;
  const avatarSize = mix(mix(8 * s, 68 * k, portrait), 64, land);
  const avatarX = mix(mix(39 * s, -AVATAR_GAP * k, portrait), 24, land);
  const avatarY = mix(mix(7 * s, 0, portrait), 32, land);

  return (
    <div
      style={{
        position: "absolute",
        left: pose.x,
        top: pose.y + (1 - enter) * 26,
        width: pose.width,
        height: pose.height,
        opacity: enter,
        scale: String(0.94 + 0.06 * enter),
        zIndex: 6 - index,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: first ? mixColor(site.indigoBright, ground, white) : ground,
          borderRadius: `${corner(6)}px ${corner(22)}px ${corner(22, index === 5 ? 30 : 0)}px ${corner(22)}px`,
          borderBottom: `1.5px solid ${index < 5 ? `oklch(0.912 0.008 277 / ${details})` : "transparent"}`,
          boxSizing: "border-box",
          boxShadow: `0 14px 40px rgba(11,18,32,${0.26 * lift}), 0 2px 8px rgba(11,18,32,${0.12 * lift})`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: "0 0 1.5px 0",
          borderBottomRightRadius: index === 5 ? 30 : 0,
          backgroundColor: panel.sidebarAccent,
          opacity: Math.max(flash * 0.9, selected * 0.8),
        }}
      />
      <Avatar
        name={name}
        tone={index}
        size={avatarSize}
        initialsOpacity={first ? words : 1}
        shade={depth.avatar * (1 - land)}
        style={{
          position: "absolute",
          left: avatarX,
          top: avatarY,
          ...(first && portrait < 1
            ? { backgroundColor: mixColor(site.mint, tone.bg, ramp(frame, T.markOpens + 6, 14, soft)) }
            : {}),
        }}
      />
      <Line
        style={{
          position: "absolute",
          left: 108,
          top: 17,
          fontFamily: font.body,
          fontWeight: 600,
          fontSize: 26,
          color: panel.foreground,
          opacity: details,
        }}
      >
        {name}
      </Line>
      <div
        style={{
          position: "absolute",
          left: mix(28 * k, 108, land),
          top: mix(18 * k, 52, land),
          fontFamily: font.body,
          fontSize: TEXT,
          lineHeight: "44px",
          whiteSpace: "nowrap",
          color: mixColor(depth.text, panel.mutedForeground, ramp(land, 0.04, 0.3, soft)),
          transformOrigin: "0 0",
          scale: String(k),
          opacity: words,
        }}
      >
        {text}
      </div>
      <div
        style={{
          position: "absolute",
          right: 24 * mix(k, 1, land),
          top: mix(74 * k, 21, land),
          fontFamily: font.body,
          fontSize: mix(20 * k, 20, land),
          lineHeight: 1.2,
          color: mixColor(depth.time, "#667781", land),
          opacity: words,
        }}
      >
        {clock(l, id)}
      </div>
      <div style={{ position: "absolute", left: 108, right: 24, top: 86, height: 30, opacity: details }}>
        <OwnerText text={ui.unassigned} opacity={first ? 0 : 1 - ramp(frame, ownerAt - 5, 6, soft)} color={panel.mutedForeground} />
        {!byAi && (
          <OwnerText
            text={l.fill(ui.assignedTo, owner)}
            opacity={owned}
            color={panel.foreground}
            strong
            shift={(1 - owned) * 10}
          />
        )}
      </div>
      {byAi && (
        <AiBadge
          label={ui.ai}
          style={{
            position: "absolute",
            left: 108,
            top: 84,
            opacity: owned,
            translate: `0px ${(1 - owned) * 10}px`,
          }}
        />
      )}
    </div>
  );
};

const OwnerText: React.FC<{
  text: string;
  opacity: number;
  color: string;
  strong?: boolean;
  shift?: number;
}> = ({ text, opacity, color, strong = false, shift = 0 }) => (
  <Line
    style={{
      position: "absolute",
      left: 0,
      top: 0,
      fontFamily: font.body,
      fontWeight: strong ? 600 : 400,
      fontSize: 20,
      lineHeight: "28px",
      color,
      opacity,
      translate: `0px ${shift}px`,
    }}
  >
    {text}
  </Line>
);

const RAIL = [Activity, Inbox, BookUser, Megaphone, FileText, Workflow, Bot];

/** The panel around the rows: collapsed sidebar, title, search and filters. */
const ListCard: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const { ui } = l.t;
  const enter = ramp(frame, T.listCard, 34);
  const inside = ramp(frame, T.listCard + 18, 20, soft);
  return (
    <div
      style={{
        position: "absolute",
        left: LIST_CARD.x,
        top: LIST_CARD.y,
        width: LIST_CARD.width,
        height: LIST_CARD.height,
        borderRadius: 30,
        overflow: "hidden",
        backgroundColor: panel.card,
        boxShadow: cardShadow,
        opacity: ramp(frame, T.listCard, 16, soft),
        translate: `0px ${(1 - enter) * 60}px`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: `0 auto 0 0`,
          width: LIST.rail,
          boxSizing: "border-box",
          backgroundColor: panel.sidebar,
          borderRight: `1.5px solid ${panel.border}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: 30,
          gap: 12,
          opacity: inside,
        }}
      >
        <div style={{ marginBottom: 22 }}>
          <Mark size={52} />
        </div>
        {RAIL.map((Icon, i) => (
          <div
            key={i}
            style={{
              width: 58,
              height: 58,
              borderRadius: 16,
              display: "grid",
              placeItems: "center",
              backgroundColor: i === 1 ? panel.sidebarAccent : "transparent",
              color: i === 1 ? panel.sidebarAccentForeground : panel.mutedForeground,
            }}
          >
            <Icon size={27} strokeWidth={1.9} />
          </div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: LIST.rail,
          right: 0,
          top: 0,
          height: LIST.header,
          boxSizing: "border-box",
          borderBottom: `1.5px solid ${panel.border}`,
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          gap: 16,
          opacity: inside,
        }}
      >
        <Line style={{ fontFamily: font.body, fontWeight: 600, fontSize: 31, letterSpacing: "-0.02em", color: panel.foreground, marginRight: "auto" }}>
          {ui.inbox}
        </Line>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            height: 50,
            padding: "0 18px 0 14px",
            borderRadius: 13,
            boxShadow: `inset 0 0 0 1.5px ${panel.input}`,
            color: panel.mutedForeground,
          }}
        >
          <Search size={21} />
          <Line style={{ fontFamily: font.body, fontSize: 20 }}>{ui.search}</Line>
        </div>
        <Button variant="outline" icon={SlidersHorizontal} size={20} style={{ height: 50 }}>
          {ui.filters}
        </Button>
      </div>
    </div>
  );
};

export const Conversations: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const { texts, places } = useCrowd(l);
  const { headlines } = l.t;
  const arrivalTitle = useHeadline(headlines.arrival, 1640, 124, 1);
  const inboxOne = useHeadline(headlines.inbox[0], 640, 84, 2);
  const inboxTwo = useHeadline(headlines.inbox[1], 650, 60, 3);

  const pan = ramp(frame, T.pan, 34, inOut);
  const tilt =
    -7 * ramp(frame, T.gather, 40, inOut) +
    3.5 * ramp(frame, T.inboxTitle, T.pan - T.inboxTitle, soft) +
    7 * pan -
    3.5 * ramp(frame, T.takeOver - 40, T.detach - T.takeOver + 34, soft);
  const lift = -0.35 * Math.sin(Math.PI * pan);
  const markLetter = 1 - ramp(frame, T.markOpens - 2, 9, soft);

  return (
    <AbsoluteFill>
      {frame < 130 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <Headline setting={arrivalTitle} from={T.arrivalTitle} until={T.gather - 4} align="center" />
        </AbsoluteFill>
      )}
      {frame >= T.gather && frame < T.pan + 20 && (
        <div
          style={{
            position: "absolute",
            left: 120,
            top: 0,
            bottom: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 26,
          }}
        >
          <Headline setting={inboxOne} from={T.inboxTitle} until={T.pan - 4} />
          <Headline setting={inboxTwo} from={T.owners[1]} until={T.pan - 2} color={site.indigo200} />
        </div>
      )}
      <AbsoluteFill
        style={{
          transform: `perspective(2600px) translateZ(${lift * 420}px) rotateY(${tilt}deg) translateX(${PAN * pan}px)`,
        }}
      >
        {frame < T.gather + 34 &&
          Object.entries(places)
            .filter(([id]) => id[0] === "w")
            .map(([id, place]) => (
              <CrowdBubble key={id} l={l} id={id} text={texts[id]!} place={place} />
            ))}
        {frame >= T.listCard && pan < 1 && <ListCard l={l} />}
        {pan < 1 &&
          l.t.people.customers.map((name, i) => (
            <Conversation key={name} l={l} index={i} text={texts[`c${i}`]!} place={places[`c${i}`]!} />
          ))}
        {frame >= T.pan - 2 && <Thread l={l} />}
      </AbsoluteFill>
      {markLetter > 0 && (
        <div style={{ position: "absolute", left: MARK_LOOP.x, top: MARK_LOOP.y, opacity: markLetter }}>
          <Mark size={MARK_LOOP.size} />
        </div>
      )}
    </AbsoluteFill>
  );
};

