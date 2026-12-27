import React from "react";
import { c } from "./theme";

/** The letter in the order a pen would write it. */
const STROKES = [
  { d: "M19 39V24a5 5 0 0 1 10 0v15", from: 0, to: 0.45 },
  { d: "M29 24a5 5 0 0 1 10 0v15", from: 0.45, to: 0.82 },
  { d: "M39 24a5 5 0 0 1 6-4.9", from: 0.82, to: 1 },
] as const;

/** The Messora mark (apps/web/src/components/messora-logo.tsx), drawn in parts. */
export const Mark: React.FC<{
  readonly size: number;
  /** Scale of the bubble, growing out of the dot. */
  readonly bubble?: number;
  /** How much of the letter is drawn. */
  readonly letter?: number;
  readonly dot?: number;
  readonly fill?: string;
  readonly ink?: string;
  readonly dotFill?: string;
}> = ({ size, bubble = 1, letter = 1, dot = 1, fill = c.indigoL, ink = "#fff", dotFill = c.mint }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" style={{ display: "block", overflow: "visible" }}>
    <g transform={`translate(47 17) scale(${bubble}) translate(-47 -17)`}>
      <path
        d="M14 6h36a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10H26l-12 9v-9a10 10 0 0 1-10-10V16A10 10 0 0 1 14 6z"
        fill={fill}
      />
    </g>
    {STROKES.map(({ d, from, to }) => {
      const drawn = Math.min(1, Math.max(0, (letter - from) / (to - from)));
      return drawn > 0 ? (
        <path
          key={d}
          d={d}
          fill="none"
          stroke={ink}
          strokeWidth={4.5}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={drawn >= 1 ? undefined : `${drawn} 2`}
        />
      ) : null;
    })}
    <circle cx={47} cy={17} r={4 * dot} fill={dotFill} />
  </svg>
);
