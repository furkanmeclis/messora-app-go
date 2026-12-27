// npm run overview: genel-bakis.html (everything, with playing videos) and contact sheets in genel-bakis/*.png.
import { ensureBrowser } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { browserExecutable, data, languages, root, texts } from "./lib.mjs";

const calendar = data("calendar"), posts = data("posts"), stories = data("stories"), ads = data("ads"), kit = data("kit");
const pages = (id, n) => Array.from({ length: n }, (_, i) => `${id}${n > 1 ? `-${i + 1}` : ""}.jpg`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pic = (f, h, label, video) => `<figure>${video && existsSync(join(root, video)) ? `<video src="${video}" poster="${f}" controls preload="none" height="${h}"></video>` : `<a href="${f}"><img src="${f}" height="${h}" loading="lazy" alt="${esc(label)}"></a>`}<figcaption>${esc(label)}</figcaption></figure>`;
const sections = [];
for (const lang of languages()) {
  const p = texts(lang, "posts"), r = texts(lang, "reels"), s = texts(lang, "stories"), a = texts(lang, "ads");
  if (p.p01) {
    const o = `output/${lang}`;
    const feed = calendar.filter((d) => d.feed);
    sections.push([`akis-${lang}`, `Akış: 30 gün (${lang})`, feed.map((d) => { const reel = d.feed[0] === "r"; const f = reel ? `${o}/reels/${d.feed}-cover.jpg` : `${o}/posts/${pages(d.feed, posts[d.feed].length)[0]}`; return pic(f, 330, `Gün ${d.day} · ${d.feed}${reel ? " · Reels" : posts[d.feed].length > 1 ? ` · ${posts[d.feed].length} görsel` : ""}`, reel && `${o}/reels/${d.feed}.mp4`); })]);
    sections.push([`kaydirmali-${lang}`, `Kaydırmalı gönderiler (${lang})`, Object.entries(posts).filter(([, x]) => x.length > 1).flatMap(([id, x]) => pages(id, x.length).map((f) => pic(`${o}/posts/${f}`, 250, f.replace(".jpg", ""))))]);
    sections.push([`hikayeler-${lang}`, `Hikâyeler (${lang})`, calendar.flatMap((d) => pages(d.story, stories[d.story].length).map((f, i) => pic(`${o}/stories/${f}`, 300, `Gün ${d.day}${stories[d.story].length > 1 ? `.${i + 1}` : ""}`)))]);
  }
  if (a.a01) sections.push([`reklamlar-${lang}`, `Meta reklamları (${lang})`, Object.keys(ads).flatMap((id) => ["1x1", "4x5", "9x16"].map((f) => pic(`output/${lang}/ads/${id}-${f}.jpg`, 300, `${id} · ${f}${ads[id].video ? " · video da var" : ""}`, ads[id].video && `output/${lang}/ads/${id}-${f}.mp4`)))]);
}
sections.push(["hesap-kiti", "Hesap kiti", Object.entries(kit).flatMap(([id, k]) => (k.langs ?? [null]).map((l) => pic(`output/kit/${id}${l ? `-${l}` : ""}.png`, id.startsWith("cover") ? 190 : 250, `${id}${l ? ` · ${l}` : ""}`)))]);

const page = (list, sheet) => `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Messora sosyal medya: genel bakış</title><style>
@font-face{font-family:Jakarta;font-weight:800;src:url(studio/public/fonts/jakarta-latin-800.woff2);}@font-face{font-family:Jakarta;font-weight:800;src:url(studio/public/fonts/jakarta-latin-ext-800.woff2);unicode-range:U+0100-02BA}
body{margin:0;padding:36px;background:#DFE4F0;color:#0B1220;font:15px/1.4 system-ui,sans-serif}h1,h2{font-family:Jakarta,sans-serif;letter-spacing:-.03em;margin:0 0 18px}h1{font-size:40px}h2{font-size:28px;margin-top:${sheet ? 0 : 56}px}
.g{display:flex;flex-wrap:wrap;gap:16px}figure{margin:0}img,video{display:block;border-radius:12px;background:#0B1220;max-width:100%}figcaption{margin-top:6px;color:#4A5468;font-weight:600;font-size:14px}nav a{margin-right:18px;color:#3B4CCA;font-weight:600}</style>
${sheet ? "" : `<h1>Messora sosyal medya</h1><p>Görsele tıklayınca tam boy açılır, videolar burada oynar. Metinler: takvim.md ve reklam-metinleri.md.</p><nav>${list.map(([k, t]) => `<a href="#${k}">${t}</a>`).join(" ")}</nav>`}
${list.map(([k, t, items]) => `<h2 id="${k}">${t}</h2><div class="g">${(sheet ? items.map((x) => x.replace(/<video[^>]*poster="([^"]+)"[^>]*height="(\d+)"><\/video>/, '<img src="$1" height="$2">').replaceAll(' loading="lazy"', "")) : items).join("")}</div>`).join("\n")}</html>`;
writeFileSync(join(root, "genel-bakis.html"), page(sections, false));

const chrome = browserExecutable ?? (await ensureBrowser()).path;
mkdirSync(join(root, "genel-bakis"), { recursive: true });
const heights = { akis: 1610, kaydirmali: 1500, hikayeler: 1800, reklamlar: 1160, hesap: 1400 };
for (const s of sections) {
  const tmp = join(root, `.sheet-${s[0]}.html`);
  writeFileSync(tmp, page([s], true));
  const png = join(root, "genel-bakis", `${s[0]}.png`);
  execFileSync(chrome, ["--headless", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", `--window-size=1900,${heights[s[0].split("-")[0]]}`, "--virtual-time-budget=8000", `--screenshot=${png}`, pathToFileURL(tmp).href], { stdio: "ignore" });
  rmSync(tmp);
  console.log("✓", `genel-bakis/${s[0]}.png`);
}
