import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { z } from "zod";
import { useFonts } from "./fonts";
import { langSchema, localize } from "./i18n";
import { AiTitles } from "./scenes/AiTitles";
import { Campaign } from "./scenes/Campaign";
import { Closing } from "./scenes/Closing";
import { Conversations } from "./scenes/Conversations";
import { Sound } from "./Sound";
import { Stage } from "./Stage";

export const filmSchema = z.object({ lang: langSchema });

export const Film: React.FC<z.infer<typeof filmSchema>> = ({ lang }) => {
  const ready = useFonts();
  const l = useMemo(() => localize(lang), [lang]);
  return (
    <AbsoluteFill>
      <Stage />
      {ready && (
        <>
          <AiTitles l={l} />
          <Conversations l={l} />
          <Campaign l={l} />
          <Closing l={l} />
        </>
      )}
      <Sound />
    </AbsoluteFill>
  );
};
