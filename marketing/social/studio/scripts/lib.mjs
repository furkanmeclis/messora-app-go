import { bundle } from "@remotion/bundler";
import { openBrowser, selectComposition } from "@remotion/renderer";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const studio = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const root = resolve(studio, "..");
export const outDir = join(root, "output");

/** `--lang en,tr --only p01,r03 --set posts`: every option takes a list, none means all. */
export const options = () => {
  const o = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1]?.startsWith("--") || a[i + 1] === undefined ? true : a[++i];
  return { ...o, list: (k) => (typeof o[k] === "string" ? o[k].split(",") : null) };
};
export const read = (p) => JSON.parse(readFileSync(p, "utf8"));
export const texts = (lang, set) => { const p = join(root, "texts", lang, `${set}.json`); return existsSync(p) ? read(p) : {}; };
export const data = (set) => read(join(studio, "src/data", `${set}.json`));
export const languages = () => readdirSync(join(root, "texts"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
export const adSizes = { "1x1": [1080, 1080], "4x5": [1080, 1350], "9x16": [1080, 1920] };

/** Remotion's own browser, or the one named in REMOTION_BROWSER (or found in this cloud image). */
export const browserExecutable = process.env.REMOTION_BROWSER ?? ["/opt/pw-browsers/chromium_headless_shell", "/opt/pw-browsers/chromium"].find(existsSync) ?? null;

export const start = async () => {
  const log = console.log; console.log = (...a) => (/^(Detected differing|Memory reported|You might have|Using the lower)/.test(String(a[0])) ? undefined : log(...a));
  const serveUrl = await bundle({ entryPoint: join(studio, "src/index.ts"), publicDir: join(studio, "public") });
  const browser = await openBrowser("chrome", { browserExecutable, chromiumOptions: { gl: "swangle" } });
  const composition = (id, inputProps) => selectComposition({ serveUrl, id, inputProps, puppeteerInstance: browser, browserExecutable });
  return { serveUrl, browser, composition };
};

/** Runs jobs side by side and reports every failure at the end. */
export const pool = async (jobs, n = Math.max(1, cpus().length - 1)) => {
  const failed = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => {
    while (i < jobs.length) {
      const job = jobs[i++];
      try { await job.run(); console.log("✓", job.name); } catch (e) { failed.push(job.name); console.log("✗", job.name, String(e.message ?? e).split("\n").slice(0, 3).join(" ")); }
    }
  }));
  if (failed.length) { console.error(`${failed.length} failed: ${failed.join(", ")}`); process.exitCode = 1; }
};

const stamp = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");
/** Closed captions of the narration: one or two cues for each scene. */
export const srt = (says, seconds) => {
  let t = 0, n = 0, out = "";
  says.forEach((say, i) => {
    const length = seconds[i];
    const words = say.split(" ");
    const cues = Math.max(1, Math.ceil(say.length / 74));
    const per = Math.ceil(words.length / cues);
    for (let k = 0; k < cues; k++) {
      const part = words.slice(k * per, (k + 1) * per).join(" ");
      if (part) out += `${++n}\n${stamp(t + (length * k) / cues + 0.1)} --> ${stamp(t + (length * (k + 1)) / cues - 0.1)}\n${part}\n\n`;
    }
    t += length;
  });
  return out;
};
