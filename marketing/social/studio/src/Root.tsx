import React from "react";
import { Composition } from "remotion";
import { Kit, kitSizes } from "./Brand";
import { Picture, type PictureProps } from "./Picture";
import { measure, Video, type VideoProps } from "./Video";

const size = ({ props }: { props: { w: number; h: number } }) => ({ width: props.w, height: props.h });

export const Root: React.FC = () => (
  <>
    <Composition id="Picture" component={Picture} width={1080} height={1350} fps={30} durationInFrames={1} defaultProps={{ set: "posts", id: "p01", page: 0, lang: "en", w: 1080, h: 1350 } as PictureProps} calculateMetadata={size} />
    <Composition id="Video" component={Video} width={1080} height={1920} fps={30} durationInFrames={600} defaultProps={{ set: "reels", id: "r01", lang: "en", w: 1080, h: 1920 } as VideoProps} calculateMetadata={measure} />
    <Composition id="Kit" component={Kit} width={1080} height={1080} fps={30} durationInFrames={1} defaultProps={{ id: "profile", lang: "en" }} calculateMetadata={({ props }) => kitSizes[props.id]!} />
  </>
);
