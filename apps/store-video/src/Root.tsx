import React from "react";
import { Composition } from "remotion";
import { FORMATS, StoreHeader, StoreHeaderProps } from "./StoreHeader";

/**
 * App Store product page header (21:9) and search results (3:2) videos.
 * Apple: 5-30 s, 30 or 60 fps, muted, looping. Each clip is 15 s and loops seamlessly.
 */
const FPS = 30;
const DURATION = 15 * FPS;

const VARIANTS: { id: string; props: StoreHeaderProps }[] = [
  { id: "Header-TR", props: { lang: "tr", format: "header" } },
  { id: "Header-EN", props: { lang: "en", format: "header" } },
  { id: "Search-TR", props: { lang: "tr", format: "search" } },
  { id: "Search-EN", props: { lang: "en", format: "search" } },
];

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {VARIANTS.map(({ id, props }) => (
        <Composition
          key={id}
          id={id}
          component={StoreHeader}
          durationInFrames={DURATION}
          fps={FPS}
          width={FORMATS[props.format].width}
          height={FORMATS[props.format].height}
          defaultProps={props}
        />
      ))}
    </>
  );
};
