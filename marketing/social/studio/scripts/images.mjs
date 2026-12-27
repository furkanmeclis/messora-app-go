// npm run images -- [--lang en] [--set posts,stories,ads,covers,kit] [--only p01,a02]
import { renderStill } from "@remotion/renderer";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { adSizes, browserExecutable, data, languages, options, outDir, pool, start, texts } from "./lib.mjs";

const o = options();
const sets = o.list("set") ?? ["posts", "stories", "ads", "covers", "kit"];
const only = o.list("only");
const jobs = [];
const add = (comp, file, props) => jobs.push({ name: file, comp, props, file: join(outDir, file) });
const wanted = (id) => !only || only.includes(id);

for (const lang of o.list("lang") ?? languages()) {
  for (const set of ["posts", "stories"]) {
    if (!sets.includes(set)) continue;
    const t = texts(lang, set);
    for (const [id, pages] of Object.entries(data(set))) {
      if (!t[id] || !wanted(id)) continue;
      const [w, h] = set === "posts" ? [1080, 1350] : [1080, 1920];
      pages.forEach((_, page) => add("Picture", `${lang}/${set}/${id}${pages.length > 1 ? `-${page + 1}` : ""}.jpg`, { set, id, page, lang, w, h }));
    }
  }
  if (sets.includes("ads")) for (const id of Object.keys(data("ads"))) {
    if (!texts(lang, "ads")[id] || !wanted(id)) continue;
    for (const [name, [w, h]] of Object.entries(adSizes)) add("Picture", `${lang}/ads/${id}-${name}.jpg`, { set: "ads", id, page: 0, lang, w, h });
  }
  // The cover of a reel is its first scene, finished; the grid shows the middle 3:4 of it.
  if (sets.includes("covers")) for (const id of Object.keys(data("reels"))) if (texts(lang, "reels")[id] && wanted(id)) add("Picture", `${lang}/reels/${id}-cover.jpg`, { set: "reels", id, page: 0, lang, w: 1080, h: 1920 });
  if (sets.includes("kit")) for (const [id, k] of Object.entries(data("kit"))) if (wanted(id) && (k.langs ?? ["en"]).includes(lang) && texts(lang, "kit").words) add("Kit", `kit/${id}${k.langs?.length > 1 ? `-${lang}` : ""}.${k.jpg ? "jpg" : "png"}`, { id, lang });
}

const { serveUrl, browser, composition } = await start();
await pool(jobs.map((j) => ({ name: j.name, run: async () => {
  mkdirSync(dirname(j.file), { recursive: true });
  await renderStill({ serveUrl, composition: await composition(j.comp, j.props), inputProps: j.props, output: j.file, imageFormat: j.file.endsWith("png") ? "png" : "jpeg", ...(j.file.endsWith("png") ? {} : { jpegQuality: 90 }), puppeteerInstance: browser, browserExecutable, overwrite: true });
} })));
await browser.close({ silent: true });
