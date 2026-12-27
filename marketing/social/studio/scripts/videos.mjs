// npm run videos -- [--lang en] [--set reels,ads] [--only r01,a01] [--size 9x16]
import { renderMedia } from "@remotion/renderer";
import { mkdirSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join } from "node:path";
import { adSizes, browserExecutable, data, languages, options, outDir, pool, srt, start, texts } from "./lib.mjs";

const o = options();
const sets = o.list("set") ?? ["reels", "ads"];
const only = o.list("only");
const sizes = o.list("size");
const jobs = [];
for (const lang of o.list("lang") ?? languages()) {
  for (const set of sets) {
    const t = texts(lang, set);
    for (const [id, d] of Object.entries(data(set))) {
      if (!t[id] || (only && !only.includes(id)) || (set === "ads" && !d.video)) continue;
      for (const [size, [w, h]] of Object.entries(set === "ads" ? adSizes : { "9x16": [1080, 1920] })) {
        if (sizes && !sizes.includes(size)) continue;
        jobs.push({ file: `${lang}/${set}/${id}${set === "ads" ? `-${size}` : ""}.mp4`, props: { set, id, lang, w, h } });
      }
    }
  }
}
const { serveUrl, browser, composition } = await start();
await pool(jobs.map((j) => ({ name: j.file, run: async () => {
  const outputLocation = join(outDir, j.file);
  mkdirSync(dirname(outputLocation), { recursive: true });
  const c = await composition("Video", j.props);
  await renderMedia({
    serveUrl, composition: c, inputProps: j.props, outputLocation, codec: "h264", crf: 21, pixelFormat: "yuv420p", colorSpace: "bt709",
    audioCodec: "aac", audioBitrate: "192k", enforceAudioTrack: true, imageFormat: "jpeg", jpegQuality: 92,
    concurrency: Math.max(1, Math.floor(cpus().length / 2)), puppeteerInstance: browser, browserExecutable, overwrite: true, x264Preset: "medium",
  });
  // Captions follow the real scene lengths, so they still fit once a voice has stretched them.
  writeFileSync(outputLocation.replace(/(-\dx\d+)?\.mp4$/, ".srt"), srt(texts(j.props.lang, j.props.set)[j.props.id].slides.map((x) => x.say), c.props.seconds));
} })), 2);
await browser.close({ silent: true });
