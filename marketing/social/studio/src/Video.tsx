import { Audio } from "@remotion/media";
import { getStaticFiles } from "remotion";
import { ALL_FORMATS, Input, UrlSource } from "mediabunny";
import React from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction } from "remotion";
import { Lead, Still } from "./anim";
import { design, words, type SetName } from "./content";
import { useFonts } from "./fonts";
import { bubblePath } from "./kit";
import { inOut, ramp } from "./motion";
import { Slide } from "./slides";

export type VideoProps = {
  set: "reels" | "ads"; id: string; lang: string; w: number; h: number;
  /** Filled in by `measure`: seconds and narration of every scene. */
  seconds?: number[]; voices?: (string | null)[];
};

const FPS = 30;
const IN = 0.25;
const OUT = 0.45;

/** Narration lies in public/voice/<lang>/<id>/<scene>.mp3 (or .wav, .m4a), scenes counted from 1. A scene is never shorter than its own text needs. */
export const measure: CalculateMetadataFunction<VideoProps> = async ({ props }) => {
  const scenes = design(props.set as SetName, props.id, true);
  const files = getStaticFiles().map((f) => f.name);
  const voices = scenes.map((_, i) => ["mp3", "wav", "m4a"].map((e) => `voice/${props.lang}/${props.id}/${i + 1}.${e}`).find((f) => files.includes(f)) ?? null);
  const seconds = await Promise.all(
    scenes.map(async (s, i) => {
      const own = s.sec ?? 3;
      const file = voices[i];
      if (!file) return own;
      const input = new Input({ formats: ALL_FORMATS, source: new UrlSource(staticFile(file)) });
      return Math.max(own, (await input.computeDuration()) + IN + OUT);
    }),
  );
  return { width: props.w, height: props.h, fps: FPS, durationInFrames: Math.round(seconds.reduce((a, b) => a + b, 0) * FPS), props: { ...props, seconds, voices } };
};

/** A new colour grows out of the lower left corner in the shape of the logo's bubble. */
const Grow: React.FC<{ readonly on: boolean; readonly children: React.ReactNode }> = ({ on, children }) => {
  const frame = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const p = on ? ramp(frame, 0, 15, inOut) : 1;
  const w = W * 1.5 * p, h = H * 1.4 * p;
  const path = `path("${bubblePath(Math.max(w, 4), Math.max(h, 4), 0.12 * w, 0.1 * w)}")`;
  return (
    <AbsoluteFill style={p < 1 ? { clipPath: path, WebkitClipPath: path, width: W * 1.5, height: H * 1.7, transform: `translate(${-0.05 * W * p}px, ${H * (1 - p) - 0.1 * H * p}px)` } : undefined}>
      <div style={p < 1 ? { position: "absolute", width: W, height: H, transform: `translate(${0.05 * W * p}px, ${-H * (1 - p) + 0.1 * H * p}px)` } : { position: "absolute", inset: 0 }}>{children}</div>
    </AbsoluteFill>
  );
};

export const Video: React.FC<VideoProps> = ({ set, id, lang, seconds, voices }) => {
  const ready = useFonts();
  const scenes = design(set as SetName, id, true);
  const piece = words(lang, set, id);
  if (!ready || !seconds) return null;
  let start = 0;
  return (
    <AbsoluteFill style={{ background: "#0B1220" }}>
      <Still.Provider value={false}>
        {scenes.map((d, i) => {
          const from = Math.round(start * FPS);
          start += seconds[i]!;
          const last = i === scenes.length - 1;
          const length = Math.round(start * FPS) - from;
          const turn = i > 0 && scenes[i - 1]!.theme !== d.theme;
          return (
            <Sequence key={i} from={from} durationInFrames={length + (last ? 0 : 15)} name={`${i + 1} ${d.layout}`}>
              <Lead.Provider value={i === 0 ? 14 : 0}><Grow on={turn}><Slide d={d} t={piece.slides[i]!} kind={set === "ads" ? "ad" : "reel"} lang={lang} /></Grow></Lead.Provider>
              {voices?.[i] && <Sequence from={Math.round(IN * FPS)}><Audio src={staticFile(voices[i]!)} /></Sequence>}
              {i > 0 && <Audio src={staticFile(turn ? "audio/whoosh-1.mp3" : "audio/soft.mp3")} volume={voices?.[i] ? 0.08 : 0.22} />}
            </Sequence>
          );
        })}
      </Still.Provider>
    </AbsoluteFill>
  );
};
