import React from "react";
import { useCurrentFrame } from "remotion";
import type { Localized } from "../i18n";
import { Headline, useHeadline } from "../text";
import { site } from "../theme";
import { T } from "../timeline";

/** The headline beside the thread; its second sentence waits for the hand-over. */
export const AiTitles: React.FC<{ l: Localized }> = ({ l }) => {
  const frame = useCurrentFrame();
  const one = useHeadline(l.t.headlines.ai[0], 590, 84, 2);
  const two = useHeadline(l.t.headlines.ai[1], 590, 60, 4);
  if (frame < T.aiTitle || frame > T.detach + 14) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 1220,
        top: 0,
        bottom: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 26,
      }}
    >
      <Headline setting={one} from={T.aiTitle} until={T.detach - 2} />
      <Headline setting={two} from={T.handover} until={T.detach} color={site.indigo200} />
    </div>
  );
};
