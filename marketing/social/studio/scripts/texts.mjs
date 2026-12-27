// npm run texts: writes every document that is made of the text files: calendar, captions, ad sheet, voice scripts, account kit.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { data, languages, outDir, root, srt, studio, texts } from "./lib.mjs";

const save = (file, text) => { const p = join(root, file); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text.trimEnd() + "\n"); console.log("✓", file); };
const csv = (rows) => "\uFEFF" + rows.map((r) => r.map((x) => `"${String(x ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
const cell = (s) => String(s).replaceAll("\n", "<br>").replaceAll("|", "\\|");
const langs = languages();
const calendar = data("calendar"), posts = data("posts"), stories = data("stories"), reels = data("reels"), ads = data("ads");
const organic = langs.filter((l) => texts(l, "posts").p01);

const LINK = { organic: "https://messora.tech" };
const files = (lang, id) => id[0] === "r" ? [`output/${lang}/reels/${id}.mp4`, `output/${lang}/reels/${id}-cover.jpg`] : posts[id].map((_, i, a) => `output/${lang}/posts/${id}${a.length > 1 ? `-${i + 1}` : ""}.jpg`);
const storyFiles = (lang, id) => stories[id].map((_, i, a) => `output/${lang}/stories/${id}${a.length > 1 ? `-${i + 1}` : ""}.jpg`);
const format = (id) => id[0] === "r" ? `Reels (${Math.round(reels[id].reduce((a, s) => a + s.sec, 0))} sn)` : posts[id].length > 1 ? `Kaydırmalı, ${posts[id].length} görsel` : "Tek görsel";
const links = (l, base = "") => l.map((f) => `[${f.split("/").pop()}](${base}${f})`).join(" · ");
const alts = (x) => [x.alt].flat();

for (const lang of organic) {
  const p = texts(lang, "posts"), r = texts(lang, "reels"), s = texts(lang, "stories"), again = texts(lang, "reuse");
  const item = (id) => (id[0] === "r" ? r : p)[id];
  for (const id of [...Object.keys(p), ...Object.keys(r)]) {
    const x = item(id);
    save(`output/${lang}/${id[0] === "r" ? "reels" : "posts"}/${id}.txt`, `${x.caption}\n\n${x.hashtags}\n\n---------- ALT TEXT ----------\n${alts(x).map((a, i, l) => (l.length > 1 ? `${i + 1}. ${a}` : a)).join("\n")}`);
  }
  let md = `# 30 günlük Instagram takvimi (${lang})\n\nBu dosyayı \`npm run texts\` üretir; elle değiştirmeyin. Gün 1, hesabı açtığınız ilk gün olabilir. Saatler başlangıç önerisidir (hedef kitlenin yerel saati); ilk iki haftadan sonra Instagram İstatistikleri'ndeki “en aktif saatler”e göre düzeltin.\n\n## Bir bakışta\n\n| Gün | Paylaşım | Biçim | Konu | Hikâye | Saat |\n|---|---|---|---|---|---|\n`;
  const rows = [["Gün", "Saat", "Amaç", "Biçim", "Konu", "Dosyalar", "Metin", "Etiketler", "Alternatif metin", "Hikâye dosyaları", "Hikâye çıkartması"]];
  let days = "";
  for (const d of calendar) {
    const x = d.feed && item(d.feed);
    const st = s[d.story];
    const sticker = st.stickers.map((k, i) => (k ? `${st.stickers.length > 1 ? `${i + 1}. ekran: ` : ""}${k}` : null)).filter(Boolean);
    md += `| [${d.day}](#gün-${d.day}) | ${d.feed ?? "—"} | ${x ? format(d.feed) : "Yalnızca hikâye"} | ${x ? x.topic : st.topic} | ${d.story} (${stories[d.story].length}) | ${d.time} |\n`;
    days += `\n### Gün ${d.day}\n\n**Amaç:** ${d.goal}  \n**Saat:** ${d.time}\n`;
    if (x) {
      days += `\n**Paylaşım (${d.feed}, ${format(d.feed)}):** ${x.topic}  \n**Dosyalar:** ${links(files(lang, d.feed))} · [metin](output/${lang}/${d.feed[0] === "r" ? "reels" : "posts"}/${d.feed}.txt)\n\n${x.caption.split("\n").map((l) => `> ${l}`).join("\n")}\n>\n> ${x.hashtags}\n\n**Alternatif metin:**\n\n${alts(x).map((a, i) => `${i + 1}. ${a}`).join("\n")}\n`;
    }
    days += `\n**Hikâye (${d.story}):** ${st.topic} · ${links(storyFiles(lang, d.story))}  \n**Çıkartma:** ${sticker.join(" · ")}\n`;
    rows.push([d.day, d.time, d.goal, x ? format(d.feed) : "Yalnızca hikâye", x ? x.topic : st.topic, x ? files(lang, d.feed).join("\n") : "", x?.caption, x?.hashtags, x ? alts(x).join("\n") : "", storyFiles(lang, d.story).join("\n"), sticker.join("\n")]);
  }
  const suffix = lang === "en" ? "" : `-${lang}`;
  save(`takvim${suffix}.md`, `${md}\n✓ işareti, bilgi yarışması çıkartmasında doğru cevabı gösterir; çıkartmaya yazmayın.\n\n## Gün gün\n${days}`);
  save(`takvim${suffix}.csv`, csv(rows));

  let net = `# Aynı içerik diğer ağlarda (${lang})\n\n\`npm run texts\` üretir.\n\n| Ağ | Reels (r01–r09) | Kaydırmalı gönderi | Tek görsel | Hikâye |\n|---|---|---|---|---|\n| Facebook | Aynı MP4, Reels olarak | Aynı görseller, çoklu fotoğraf | Aynı görsel, aynı metin; etiketleri çıkarın | Aynı dosyalar; anket çıkartması varsa ekleyin |\n| LinkedIn | MP4'ü doğrudan yükleyin, .srt ekleyin | Görselleri tek PDF yapıp “belge” olarak yükleyin | Aynı görsel | Yok |\n| X | MP4 | İlk 4 görsel (sınır 4) | Aynı görsel | Yok |\n| YouTube | Shorts olarak; başlık = konu, açıklama = metnin ilk paragrafı, .srt ekleyin | Yok (Topluluk açılırsa ilk görsel) | — | Yok |\n| TikTok | Aynı MP4; ilk satır + 3 etiket | Fotoğraf modu | — | Aynı dosyalar |\n\nSıra önerisi: Instagram'dan bir gün sonra LinkedIn, aynı gün X. Üç ağda birden aynı saatte aynı metni paylaşmayın.\n`;
  for (const [id, x] of Object.entries(again)) net += `\n## ${id} · ${item(id).topic}\n\n**LinkedIn**\n\n${x.linkedin.split("\n").map((l) => `> ${l}`).join("\n")}\n\n**X** (${x.x.length}/280)\n\n${x.x.split("\n").map((l) => `> ${l}`).join("\n")}\n`;
  save(`diger-aglar${suffix}.md`, net);
}

// Ads: one sheet for all languages.
const adLangs = langs.filter((l) => texts(l, "ads").a01).sort((a, b) => (b === "tr") - (a === "tr"));
const url = (lang, id) => `${LINK.organic}${texts(lang, "ads")[id].page}`;
const params = (lang, content) => `utm_source=meta&utm_medium=paid_social&utm_campaign=tr-start-${lang}&utm_content=${content}`;
let sheet = `# Meta reklam metinleri\n\n\`npm run texts\` üretir. Kampanya yapısı, testler ve ölçüm: [reklam-plani.md](reklam-plani.md).\n\nHer fikir 1:1, 4:5 ve 9:16 görsel; a01, a02, a03 ve a05 ayrıca video. Sayılar karakter sayısıdır: ana metin en çok 125, başlık en çok 40, açıklama en çok 30.\n`;
const adRows = [["Dil", "Reklam", "Fikir", "Metin no", "Ana metin", "Başlık", "Açıklama", "Düğme", "Hedef sayfa", "URL parametreleri (görsel)", "URL parametreleri (video)", "Dosyalar"]];
for (const id of Object.keys(ads)) {
  sheet += `\n## ${id} · ${texts("tr", "ads")[id].topic}\n`;
  for (const lang of adLangs) {
    const x = texts(lang, "ads")[id];
    const names = ["1x1", "4x5", "9x16"].flatMap((f) => [`output/${lang}/ads/${id}-${f}.jpg`, ...(ads[id].video ? [`output/${lang}/ads/${id}-${f}.mp4`] : [])]);
    const list = (k) => x[k].map((t, i) => `${i + 1}. ${t} *(${t.length})*`).join("\n");
    sheet += `\n### ${lang === "tr" ? "Türkçe" : lang === "en" ? "İngilizce" : lang}\n\n${links(names)}\n\n**Ana metin**\n${list("primary")}\n\n**Başlık**\n${list("headlines")}\n\n**Açıklama**\n${list("descriptions")}\n\n- **Düğme:** ${x.cta}\n- **Kime:** ${x.audience}\n- **Karşılaştırın:** ${x.test}\n- **Hedef:** \`${url(lang, id)}\`\n- **URL parametreleri:** \`${params(lang, `${id}-img-t1`)}\`${ads[id].video ? ` (videoda \`${id}-vid-t1\`)` : ""}\n`;
    x.primary.forEach((t, i) => adRows.push([lang, id, x.topic, i + 1, t, x.headlines[i], x.descriptions[i % x.descriptions.length], x.cta, url(lang, id), params(lang, `${id}-img-t${i + 1}`), ads[id].video ? params(lang, `${id}-vid-t${i + 1}`) : "", names.join("\n")]));
  }
}
save("reklam-metinleri.md", sheet);
save("reklam-metinleri.csv", csv(adRows));

// Voice scripts and closed captions.
for (const lang of langs) {
  const v = texts(lang, "voice");
  for (const [set, designs] of [["reels", reels], ["ads", Object.fromEntries(Object.entries(ads).filter(([, d]) => d.video).map(([k, d]) => [k, d.video]))]]) {
    const t = texts(lang, set);
    let md = "";
    for (const [id, scenes] of Object.entries(designs)) {
      if (!t[id]?.slides) continue;
      let at = 0;
      md += `\n## ${id} · ${t[id].topic}\n\n| Sahne | Süre | Metin | Dosya |\n|---|---|---|---|\n`;
      scenes.forEach((s, i) => { md += `| ${i + 1} | ${at.toFixed(1)}–${(at + s.sec).toFixed(1)} sn | ${cell(t[id].slides[i].say)} | \`studio/public/voice/${lang}/${id}/${i + 1}.mp3\` |\n`; at += s.sec; });
      // Scenes with a voice have other lengths; then `npm run videos` writes the captions.
      if (!existsSync(join(studio, "public/voice", lang, id))) save(`output/${lang}/${set}/${id}.srt`, srt(t[id].slides.map((x) => x.say), scenes.map((s) => s.sec)));
    }
    if (md) save(`ses-metinleri/${lang}-${set}.md`, `# Seslendirme metinleri: ${set === "reels" ? "Reels" : "reklam videoları"} (${lang})\n\n\`npm run texts\` üretir.\n\n- **Ses:** ${v.voice}\n- **Tempo:** ${v.pace}\n- **Okunuş:** ${Object.entries(v.say).map(([a, b]) => `${a} → ${b}`).join("; ")}\n- **Ayar önerisi:** ${v.settings}\n\nHer sahneyi ayrı seslendirin ve tablodaki ada kaydedin. Süreler sessiz sürümündür: ses daha uzunsa sahne kendiliğinden uzar. Sonra \`npm run videos -- --lang ${lang} --only <numara>\`.\n${md}`);
  }
}

// Account kit.
const nets = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", x: "X", youtube: "YouTube", tiktok: "TikTok" };
const covers = { facebook: "cover-facebook", linkedin: "cover-linkedin", x: "cover-x", youtube: "cover-youtube" };
let kit = `# Hesap kiti\n\n\`npm run texts\` üretir. Hesapları siz açarsınız; burada açılmış hesap yok.\n\n## Kullanıcı adı\n\n**Hiçbirinin boş olup olmadığına bakılmadı.** Altı ağda da aynı adı almaya çalışın; sırayla deneyin:\n\n1. \`messora\`\n2. \`messora.tech\` (X ve LinkedIn noktaya izin vermez: \`messoratech\`)\n3. \`messorahq\`\n4. \`getmessora\`\n5. \`messoraapp\`\n\nAdda “WhatsApp”, “WA” ya da “Meta” kullanmayın; marka kuralları buna izin vermez.\n\n## Profil ve kapak görselleri\n\n- Profil (altı ağ): [profile.png](output/kit/profile.png); koyu yedek: [profile-dark.png](output/kit/profile-dark.png). Daire içinde kırpılmaya uygun.\n- TikTok ve Instagram'da kapak yok.\n`;
for (const [n, f] of Object.entries(covers)) kit += `- ${nets[n]} kapağı: ${langs.filter((l) => texts(l, "kit").words).map((l) => `[${l}](output/kit/${f}-${l}.png)`).join(" · ")}\n`;
kit += `\nHesap dili İngilizce olacağı için İngilizce kapakla başlayın; Türkçe sürüm ileride ayrı bir hesap ya da dil değişikliği için hazır.\n\n## Instagram öne çıkanlar\n\n| Kapak | İngilizce ad | Türkçe ad | Ne konur |\n|---|---|---|---|\n`;
const what = { tips: "s02, s04, s05, s14, s22, s26", howto: "s07, s09, s18, s19", product: "s03, s16, s28", sectors: "s08, s13, s21, s27", ask: "soru çıkartmalarına verdiğiniz cevaplar", app: "s25" };
for (const [k, w] of Object.entries(what)) kit += `| [${k}](output/kit/highlight-${k}.png) | ${texts("en", "kit").highlights[k]} | ${texts("tr", "kit").highlights[k]} | ${w} |\n`;
kit += "\n## Tanıtım yazıları\n";
for (const [n, label] of Object.entries(nets)) {
  kit += `\n### ${label}\n`;
  for (const l of langs) {
    const b = texts(l, "kit").bios?.[n];
    if (!b) continue;
    kit += `\n**${l === "tr" ? "Türkçe" : l === "en" ? "İngilizce" : l}** (${b.text.length}/${b.limit})\n\n- Ad: ${b.name}\n- Kategori: ${b.category}\n- Bağlantı: \`${b.link}\`\n\n\`\`\`text\n${b.text}\n\`\`\`\n${b.about ? `\nHakkında bölümü (${b.about.length}/2000):\n\n\`\`\`text\n${b.about}\n\`\`\`\n` : ""}`;
  }
}
save("hesap-kiti.md", kit);
