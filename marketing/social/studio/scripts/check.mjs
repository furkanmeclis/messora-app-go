// npm run check: lengths, missing texts and files, forbidden words. Texts that do not fit a design stop `npm run images`.
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { data, languages, outDir, root, texts } from "./lib.mjs";

const bad = [];
const need = (ok, message) => { if (!ok) bad.push(message); };
const posts = data("posts"), stories = data("stories"), reels = data("reels"), ads = data("ads"), calendar = data("calendar");
const strings = (o, path = "") => typeof o === "string" ? [[path, o]] : o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => strings(v, `${path}/${k}`)) : [];

for (const lang of languages()) {
  for (const [set, designs] of [["posts", posts], ["stories", stories], ["reels", reels]]) {
    const t = texts(lang, set);
    if (!Object.keys(t).length) continue;
    for (const [id, pages] of Object.entries(designs)) {
      const x = t[id];
      need(x, `${lang}/${set}: ${id} is missing`);
      if (!x) continue;
      need(x.slides.length === pages.length, `${lang}/${id}: ${x.slides.length} texts for ${pages.length} pages`);
      if (set === "posts") need(x.alt.length === pages.length && x.alt.every((a) => a.length <= 200), `${lang}/${id}: one alt text of at most 200 characters for each picture`);
      if (set === "stories") need(x.stickers.length === pages.length, `${lang}/${id}: a sticker or null for each frame`);
      if (set !== "stories") {
        need(`${x.caption}\n\n${x.hashtags}`.length <= 2200, `${lang}/${id}: caption over 2,200`);
        need(x.hashtags.split(" ").length <= 5, `${lang}/${id}: more than 5 hashtags`);
      }
      if (set === "reels") {
        const sec = pages.reduce((a, s) => a + s.sec, 0);
        need(sec >= 15 && sec <= 30, `${id}: ${sec} s`);
        need(x.slides.every((s) => s.say), `${lang}/${id}: narration missing`);
      }
      const dir = join(outDir, lang, set);
      const names = set === "reels" ? [`${id}.mp4`, `${id}-cover.jpg`, `${id}.srt`, `${id}.txt`] : pages.map((_, i) => `${id}${pages.length > 1 ? `-${i + 1}` : ""}.jpg`);
      for (const n of names) need(existsSync(join(dir, n)), `not rendered: ${lang}/${set}/${n}`);
    }
  }
  for (const [id, x] of Object.entries(texts(lang, "reuse"))) need(x.x.length <= 280 && x.linkedin.length <= 3000, `${lang}/${id}: too long for X or LinkedIn`);
  for (const [id, x] of Object.entries(texts(lang, "ads"))) {
    for (const [k, max] of [["primary", 125], ["headlines", 40], ["descriptions", 30]]) for (const s of x[k]) need(s.length <= max, `${lang}/${id} ${k}: ${s.length} > ${max}: ${s}`);
    if (ads[id].video) { need(x.slides?.length === ads[id].video.length, `${lang}/${id}: scenes`); need(ads[id].video.reduce((a, s) => a + s.sec, 0) < 16, `${id}: over 16 s, stories would split it`); }
    for (const f of ["1x1", "4x5", "9x16"]) for (const e of ["jpg", ...(ads[id].video ? ["mp4"] : [])]) need(existsSync(join(outDir, lang, "ads", `${id}-${f}.${e}`)), `not rendered: ${lang}/ads/${id}-${f}.${e}`);
  }
  for (const [n, b] of Object.entries(texts(lang, "kit").bios ?? {})) need(b.text.length <= b.limit, `${lang}/${n}: bio ${b.text.length} > ${b.limit}`);
  for (const set of readdirSync(join(root, "texts", lang))) for (const [path, s] of strings(texts(lang, set.replace(".json", "")))) {
    need(!/Whats ?app\b|Whatsapp|WHATSAPP/.test(s) || /WhatsApp/.test(s) && !/Whatsapp|WHATSAPP|Whats app/.test(s), `${lang}/${set}${path}: write "WhatsApp"`);
    need(!/\+?\d{10,}/.test(s), `${lang}/${set}${path}: looks like a phone number`);
    need(!/Android|[€$₺]\s?\d|\d\s?(₺|TL|EUR|USD)\b/.test(s) || /An Android version is on its way/.test(s), `${lang}/${set}${path}: price or Android`);
    need(!/\w'\w/.test(s) || path.endsWith("/say"), `${lang}/${set}${path}: straight apostrophe`);
  }
}
const planned = calendar.map((d) => d.feed).filter(Boolean);
need(calendar.length === 30 && new Set(planned).size === planned.length, "the calendar needs 30 days without repeats");
for (const id of [...Object.keys(posts), ...Object.keys(reels)]) need(planned.includes(id), `${id} is not in the calendar`);

let total = 0;
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else { const s = statSync(p).size; total += s; need(s < 50e6, `${p} is over 50 MB`); } } };
walk(outDir);
need(total < 300e6, `output is ${(total / 1e6).toFixed(0)} MB`);
console.log(bad.length ? bad.map((b) => `✗ ${b}`).join("\n") : "✓ everything fits", `(${(total / 1e6).toFixed(1)} MB)`);
process.exitCode = bad.length ? 1 : 0;
