import { Easing, interpolate, interpolateColors } from "remotion";

export const out = Easing.bezier(0.16, 1, 0.3, 1);
export const inOut = Easing.bezier(0.7, 0, 0.2, 1);
export const soft = Easing.bezier(0.45, 0, 0.25, 1);
export const inward = Easing.bezier(0.6, 0, 0.85, 0.35);

/** Progress from 0 to 1, starting at `from` and lasting `length` frames. */
export const ramp = (
  frame: number,
  from: number,
  length: number,
  easing: (n: number) => number = out,
) =>
  interpolate(frame, [from, from + length], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });

export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

export const mixColor = (a: string, b: string, p: number) =>
  interpolateColors(p, [0, 1], [a, b]);
