import React, { createContext, useContext } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { out, ramp } from "./motion";

/** Images show the finished state; in a video every element enters at its second. */
export const Still = createContext(true);

/** Frames by which the first scene is ahead: a video must not open on an empty picture. */
export const Lead = createContext(0);

/** `(second, length) => 0…1`, measured from the start of the scene. */
export const useAnim = () => {
  const still = useContext(Still);
  const lead = useContext(Lead);
  const frame = useCurrentFrame() + lead;
  const { fps } = useVideoConfig();
  return (at: number, length = 0.6, easing = out) => (still ? 1 : ramp(frame, at * fps, length * fps, easing));
};
export const useStill = () => useContext(Still);

/** Moves a block in from below while it fades in. */
export const Rise: React.FC<{ readonly at: number; readonly children: React.ReactNode; readonly by?: number; readonly style?: React.CSSProperties; readonly origin?: string }> = ({ at, children, by = 46, style, origin }) => {
  const p = useAnim()(at, 0.55);
  return <div style={{ opacity: Math.min(1, p * 1.6), transform: `translateY(${(1 - p) * by}px)${origin ? ` scale(${0.86 + 0.14 * p})` : ""}`, transformOrigin: origin, ...style }}>{children}</div>;
};
