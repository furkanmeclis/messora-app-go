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
/** Closed captions of the narration, cut at the ends of sentences; long sentences are cut at a comma or a space. */
export const srt = (says, seconds) => {
  let start = 0, n = 0, out = "";
  says.forEach((say, i) => {
    const parts = say.split(/(?<=[.?!…])\s+/).flatMap((s) => {
      if (s.length <= 84) return [s];
      const half = s.length / 2;
      const cut = [...s.matchAll(/, | /g)].map((m) => [m.index + m[0].length, Math.abs(m.index - half) - (m[0] === ", " ? 18 : 0)]).sort((a, b) => a[1] - b[1])[0][0];
      return [s.slice(0, cut).trim(), s.slice(cut)];
    });
    const cues = parts.reduce((all, s) => (all.length && all.at(-1).length + s.length < 60 ? [...all.slice(0, -1), `${all.at(-1)} ${s}`] : [...all, s]), []);
    const total = cues.join("").length;
    let t = start;
    for (const c of cues) {
      const end = t + (seconds[i] * c.length) / total;
      out += `${++n}\n${stamp(t + 0.05)} --> ${stamp(end - 0.05)}\n${c}\n\n`;
      t = end;
    }
    start += seconds[i];
  });
  return out;
};
