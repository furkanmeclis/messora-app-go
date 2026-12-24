import React from "react";
import { Composition } from "remotion";
import { Film, filmSchema } from "./Film";
import { DURATION, FPS, HEIGHT, WIDTH } from "./timeline";

export const Root: React.FC = () => (
  <Composition
    id="ProductFilm"
    component={Film}
    schema={filmSchema}
    defaultProps={{ lang: "tr" }}
    durationInFrames={DURATION}
    fps={FPS}
    width={WIDTH}
    height={HEIGHT}
  />
);
