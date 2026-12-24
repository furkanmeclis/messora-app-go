import { Bot, CheckCheck, ChevronDown, Hand, Paperclip, Send, Smile, Sparkles, UserRound } from "lucide-react";
import React, { useLayoutEffect, useRef } from "react";
import { cancelRender, useCurrentFrame } from "remotion";
import { THREAD, THREAD_X } from "../geometry";
import type { Localized } from "../i18n";
import { inOut, mix, ramp, soft } from "../motion";
import { Line, snugWidth, textWidth } from "../text";
import { font, panel } from "../theme";
import { T } from "../timeline";
import { Avatar, Button, cardShadow, Pointer, Spinner } from "../ui";

const HEADER = 196;
const COMPOSER = 94;
const BANNER = 132;
const BODY = 29;

const Bubble: React.FC<{
  readonly kind: "in" | "ai" | "agent";
  readonly time: string;
  readonly from: number;
  readonly label?: string;
  readonly children: string;
}> = ({ kind, time, from, label, children }) => {
  const frame = useCurrentFrame();
  const open = ramp(frame, from, 16, inOut);
  const enter = ramp(frame, from + 3, 22);
  if (open === 0) return null;
  const outbound = kind !== "in";
  return (
    <div style={{ display: "grid", gridTemplateRows: `${open}fr`, justifyItems: outbound ? "end" : "start" }}>
      <div style={{ minHeight: 0, paddingTop: 16 }}>
        <div
          style={{
            borderRadius: outbound ? "18px 4px 18px 18px" : "4px 18px 18px 18px",
            padding: "13px 20px 11px",
            fontFamily: font.body,
            fontSize: BODY,
            lineHeight: 1.36,
            color: panel.bubbleText,
            backgroundColor:
              kind === "in" ? panel.bubbleIn : kind === "ai" ? panel.aiBubble : panel.bubbleOut,
            boxShadow:
              kind === "ai"
                ? "0 0 0 1.5px rgba(167,139,250,.6), 0 1px 3px rgba(11,18,32,.1)"
                : "0 1px 3px rgba(11,18,32,.12)",
            opacity: enter,
            translate: `0px ${(1 - enter) * 22}px`,
            scale: String(0.97 + 0.03 * enter),
            transformOrigin: outbound ? "100% 100%" : "0% 100%",
          }}
        >
          {label && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 20, fontWeight: 600, color: panel.aiText }}>
              <Sparkles size={18} strokeWidth={2.3} />
              {label}
            </div>
          )}
          <div style={{ width: snugWidth(children, BODY, 720) }}>{children}</div>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: 6,
              fontSize: 19,
              lineHeight: 1.25,
              opacity: 0.6,
            }}
          >
            {time}
            {outbound && <CheckCheck size={20} strokeWidth={2} />}
          </div>
        </div>
      </div>
    </div>
  );
};

/** Stops the render when the messages of a language outgrow the thread. */
const Messages: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (outer.current && inner.current && inner.current.offsetHeight > outer.current.offsetHeight) {
      cancelRender(
        new Error(`Messages do not fit: ${inner.current.offsetHeight} > ${outer.current.offsetHeight} px`),
      );
    }
  });
  return (
    <div
      ref={outer}
      style={{
        flex: 1,
        minHeight: 0,
        backgroundColor: panel.chat,
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        overflow: "hidden",
      }}
    >
      <div ref={inner} style={{ padding: "4px 30px 26px" }}>
        {children}
      </div>
    </div>
  );
};

const inline: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 10 };

/** Two values in the same place, the second one replacing the first. */
const Swap: React.FC<{
  readonly at: number;
  readonly before: string;
  readonly after: string;
  readonly icons?: readonly [React.ReactNode, React.ReactNode];
}> = ({ at, before, after, icons }) => {
  const frame = useCurrentFrame();
  const p = ramp(frame, at, 14, soft);
  return (
    <span
      style={{
        display: "inline-grid",
        alignItems: "center",
        width: mix(textWidth(before, 20, 600), textWidth(after, 20, 600), p) + (icons ? 33 : 0) + 1,
      }}
    >
      <span style={{ ...inline, gridArea: "1 / 1", opacity: 1 - Math.min(1, p * 2) }}>
        {icons?.[0]}
        {before}
      </span>
      <span style={{ ...inline, gridArea: "1 / 1", opacity: Math.max(0, p * 2 - 1) }}>
        {icons?.[1]}
        {after}
      </span>
    </span>
  );
};

/** The conversation of the first customer: AI answers, is unsure, a person takes over. */
export const Thread: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const { ui, people, conversation } = l.t;
  const name = people.customers[0];
  const enter = ramp(frame, T.pan, 24, soft);
  const leave = ramp(frame, T.detach, 11, soft);
  const thinking = ramp(frame, T.thinking, 10, soft) * (1 - ramp(frame, T.aiAnswer - 2, 8, soft));
  const banner = ramp(frame, T.handover, 20, inOut) * (1 - ramp(frame, T.takeOver + 6, 18, inOut));
  const bannerIn = ramp(frame, T.handover + 6, 18, soft);
  const press = ramp(frame, T.takeOver - 3, 4, soft) * (1 - ramp(frame, T.takeOver + 2, 7, soft));
  const move = ramp(frame, T.takeOver - 34, 28, inOut);

  return (
    <div
      style={{
        position: "absolute",
        left: THREAD_X,
        top: THREAD.y,
        width: THREAD.width,
        height: THREAD.height,
        opacity: enter * (1 - leave),
        scale: String(1 - 0.05 * leave),
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: 30,
          overflow: "hidden",
          backgroundColor: panel.card,
          boxShadow: cardShadow,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            height: HEADER,
            flex: "none",
            boxSizing: "border-box",
            padding: "26px 34px 0",
            borderBottom: `1.5px solid ${panel.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <Avatar name={name} tone={0} size={76} style={{ opacity: frame >= T.detach ? 0 : 1 }} />
            <div>
              <Line style={{ fontFamily: font.body, fontWeight: 600, fontSize: 31, letterSpacing: "-0.015em", color: panel.foreground }}>
                {name}
              </Line>
              <Line style={{ fontFamily: font.body, fontSize: 21, color: panel.mutedForeground }}>
                {`WhatsApp · ${people.phone}`}
              </Line>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 17 }}>
            <Button variant="outline" size={20}>
              <Swap
                at={T.takeOver + 2}
                before={ui.ai}
                after={ui.person}
                icons={[<Bot key="ai" size={23} color={panel.ai} />, <UserRound key="person" size={23} />]}
              />
              <ChevronDown size={19} opacity={0.55} />
            </Button>
            <Button variant="outline" size={20}>
              <Swap at={T.takeOver + 2} before={ui.unassigned} after={people.agent} />
              <ChevronDown size={19} opacity={0.55} />
            </Button>
            <span
              style={{
                ...inline,
                fontFamily: font.body,
                fontSize: 20,
                color: panel.mutedForeground,
                opacity: thinking,
                marginLeft: 6,
              }}
            >
              <Spinner size={21} turn={(frame - T.thinking) * 11} />
              {ui.thinking}
            </span>
          </div>
        </div>

        <div style={{ height: BANNER * banner, flex: "none", overflow: "hidden" }}>
          <div
            style={{
              height: BANNER,
              boxSizing: "border-box",
              padding: "0 34px",
              display: "flex",
              alignItems: "center",
              gap: 18,
              backgroundColor: "#fef4e2",
              borderBottom: "1.5px solid #f6c26b",
              fontFamily: font.body,
              color: panel.foreground,
            }}
          >
            <Hand size={28} color="#b45309" style={{ flex: "none", opacity: bannerIn }} />
            <div style={{ flex: 1, minWidth: 0, opacity: bannerIn }}>
              <Line style={{ fontWeight: 600, fontSize: 24 }}>{ui.handedOver}</Line>
              <Line style={{ fontSize: 21, marginTop: 1 }}>{ui.unsure}</Line>
              <Line style={{ fontSize: 21, color: panel.mutedForeground, marginTop: 1 }}>
                {l.fill(ui.need, conversation.need)}
              </Line>
            </div>
            <Button icon={Hand} size={21} pressed={press} style={{ opacity: bannerIn, flex: "none" }}>
              {ui.takeOver}
            </Button>
          </div>
        </div>

        <Messages>
          <div style={{ display: "flex", justifyContent: "center", paddingTop: 14 }}>
            <span
              style={{
                borderRadius: 10,
                padding: "5px 16px",
                backgroundColor: "rgba(255,255,255,.9)",
                boxShadow: "0 1px 3px rgba(11,18,32,.1)",
                fontFamily: font.body,
                fontSize: 19,
                fontWeight: 600,
                color: "#54656f",
              }}
            >
              {ui.today}
            </span>
          </div>
          <Bubble kind="in" time={l.time(14, 2)} from={-60}>
            {conversation.question}
          </Bubble>
          <Bubble kind="ai" time={l.time(14, 2)} from={T.aiAnswer} label={ui.ai}>
            {conversation.aiAnswer}
          </Bubble>
          <Bubble kind="in" time={l.time(14, 3)} from={T.followUp}>
            {conversation.followUp}
          </Bubble>
          <Bubble kind="agent" time={l.time(14, 4)} from={T.agentReply}>
            {conversation.agentReply}
          </Bubble>
        </Messages>

        <div
          style={{
            height: COMPOSER,
            flex: "none",
            boxSizing: "border-box",
            borderTop: `1.5px solid ${panel.border}`,
            padding: "0 24px",
            display: "flex",
            alignItems: "center",
            gap: 18,
            color: panel.mutedForeground,
          }}
        >
          <Paperclip size={25} />
          <Smile size={25} />
          <Line style={{ fontFamily: font.body, fontSize: 23, flex: 1 }}>{ui.reply}</Line>
          <span
            style={{
              width: 54,
              height: 54,
              borderRadius: 15,
              display: "grid",
              placeItems: "center",
              backgroundColor: panel.primary,
              color: panel.primaryForeground,
            }}
          >
            <Send size={24} />
          </span>
        </div>
      </div>
      <Pointer
        x={mix(THREAD.width - 40, THREAD.width - 128, move)}
        y={mix(560, HEADER + BANNER / 2 + 4, move)}
        press={press}
        opacity={ramp(frame, T.takeOver - 34, 10, soft) * (1 - ramp(frame, T.takeOver + 12, 10, soft))}
      />
    </div>
  );
};
