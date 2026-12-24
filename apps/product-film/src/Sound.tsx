import { Audio } from "@remotion/media";
import React from "react";
import { interpolate, staticFile } from "remotion";
import { DURATION, T } from "./timeline";

const MUSIC_VOLUME = 0.8;

const effects: readonly { from: number; file: string; volume: number }[] = [
  { from: T.markOpens, file: "pop", volume: 0.3 },
  { from: 50, file: "pop", volume: 0.16 },
  { from: 64, file: "pop", volume: 0.14 },
  { from: 76, file: "pop", volume: 0.12 },
  { from: 86, file: "pop", volume: 0.1 },
  { from: T.gather + 4, file: "slide", volume: 0.22 },
  { from: T.owners[0], file: "tick", volume: 0.14 },
  { from: T.owners[1], file: "tick", volume: 0.12 },
  { from: T.owners[3], file: "tick", volume: 0.12 },
  { from: T.owners[4], file: "tick", volume: 0.12 },
  { from: T.pan + 8, file: "whoosh-1", volume: 0.16 },
  { from: T.aiAnswer, file: "pop", volume: 0.26 },
  { from: T.followUp, file: "pop", volume: 0.2 },
  { from: T.handover + 2, file: "soft", volume: 0.3 },
  { from: T.takeOver, file: "click", volume: 0.4 },
  { from: T.agentReply, file: "pop", volume: 0.26 },
  { from: T.dots, file: "soft", volume: 0.42 },
  { from: T.start, file: "click", volume: 0.45 },
  { from: T.converge + 8, file: "whoosh-1", volume: 0.16 },
  { from: T.mark + 2, file: "soft", volume: 0.5 },
];

/** Music and effects of the version with sound (sources and licences in CREDITS.md). */
export const Sound: React.FC = () => (
  <>
    <Audio
      src={staticFile("audio/music.mp3")}
      volume={(f) =>
        interpolate(f, [0, 8, DURATION - 56, DURATION - 4], [0, MUSIC_VOLUME, MUSIC_VOLUME, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      }
    />
    {effects.map(({ from, file, volume }) => (
      <Audio key={`${file}-${from}`} from={from} src={staticFile(`audio/${file}.mp3`)} volume={volume} />
    ))}
  </>
);
