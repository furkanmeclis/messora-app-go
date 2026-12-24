import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { site } from "./theme";
import { DURATION } from "./timeline";

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** The night stage of the website's dark sections: top light, fine grid, grain. Its light drifts once per loop. */
export const Stage: React.FC = () => {
  const turn = (useCurrentFrame() / DURATION) * Math.PI * 2;
  const x = 50 + Math.sin(turn) * 9;
  return (
    <AbsoluteFill style={{ backgroundColor: site.night }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(62% 64% at ${x}% -10%, rgba(91,107,240,.30), transparent 72%), radial-gradient(46% 50% at ${104 - x * 0.2}% 104%, rgba(59,76,202,.16), transparent 72%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px)",
          backgroundSize: "96px 96px",
          backgroundPosition: "0 -12px",
          maskImage: "radial-gradient(110% 80% at 50% 0%, #000 25%, transparent 80%)",
        }}
      />
      <AbsoluteFill style={{ backgroundImage: NOISE, opacity: 0.03 }} />
    </AbsoluteFill>
  );
};
