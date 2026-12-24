import React, { useMemo } from "react";
import { AbsoluteFill, Easing, useCurrentFrame } from "remotion";
import { MARK_CLOSING, MARK_LOOP } from "../geometry";
import type { Localized } from "../i18n";
import { Mark } from "../Mark";
import { inOut, mix, ramp, soft } from "../motion";
import { Headline, textWidth, useHeadline } from "../text";
import { font, site } from "../theme";
import { DURATION, T } from "../timeline";

const WORD = "messora";
const WORD_SIZE = 138;
const GAP = 34;

/** Where the mark and the wordmark stand, centred as one. */
export const useLockup = () =>
  useMemo(() => {
    const { size, y } = MARK_CLOSING;
    const word = textWidth(WORD, WORD_SIZE, 800, font.head, -0.03);
    const x = 960 - (size + GAP + word) / 2;
    return { x, y, size, word, dot: { x: x + (47 / 64) * size, y: y + (17 / 64) * size } };
  }, []);

/** The dots meet in the mint dot, the mark grows out of it, then everything returns to the first frame. */
export const Closing: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const lockup = useLockup();
  const line = useHeadline(l.t.headlines.closing, 1500, 82, 1);
  if (frame < T.converge + 20) return null;
  const back = ramp(frame, T.loop + 2, DURATION - T.loop - 4, inOut);
  const word = ramp(frame, T.wordmark, 30);
  const wordLeaves = ramp(frame, T.loop, 14, soft);
  const dot = ramp(frame, T.converge + 20, 16, Easing.out(Easing.quad));
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: mix(lockup.x, MARK_LOOP.x, back),
          top: mix(lockup.y, MARK_LOOP.y, back),
        }}
      >
        <Mark
          size={mix(lockup.size, MARK_LOOP.size, back)}
          bubble={ramp(frame, T.mark, 26)}
          letter={ramp(frame, T.mark + 8, 26, inOut)}
          dot={dot * mix(1.7, 1, ramp(frame, T.mark, 20))}
        />
      </div>
      <div
        style={{
          position: "absolute",
          left: lockup.x + lockup.size + GAP - 20,
          top: lockup.y - 22,
          height: lockup.size,
          paddingLeft: 20,
          paddingRight: 20,
          display: "flex",
          alignItems: "center",
          fontFamily: font.head,
          fontWeight: 800,
          fontSize: WORD_SIZE,
          letterSpacing: "-0.03em",
          lineHeight: 1.3,
          color: site.onDark,
          opacity: ramp(frame, T.wordmark, 14, soft) * (1 - wordLeaves),
          translate: `${(1 - word) * -46}px 0px`,
        }}
      >
        {WORD}
      </div>
      <div
        style={{ position: "absolute", left: 0, right: 0, top: 596, display: "flex", justifyContent: "center" }}
      >
        <Headline setting={line} from={T.line} until={T.loop - 2} exit={14} align="center" color={site.indigo200} />
      </div>
    </AbsoluteFill>
  );
};
