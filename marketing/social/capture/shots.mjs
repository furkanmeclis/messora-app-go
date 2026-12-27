// Real pictures of the panel for the posts, taken from a local test stack with made-up records.
// See README.md in this folder. Usage: STATE=<dir with state-<lang>.json and seed-<lang>.json> node shots.mjs [en|tr …]
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const here = dirname(fileURLToPath(import.meta.url));
const state = process.env.STATE;
const only = process.env.ONLY?.split(",");
const langs = process.argv.slice(2).length ? process.argv.slice(2) : ["en", "tr"];

const browser = await chromium.launch({ args: ["--host-resolver-rules=MAP *.e2e.localhost 127.0.0.1"] });
for (const lang of langs) {
  const seed = JSON.parse(readFileSync(join(state, `seed-${lang}.json`), "utf8"));
  const out = process.env.OUT ? join(process.env.OUT, lang) : join(here, "../studio/public/shots", lang);
  mkdirSync(out, { recursive: true });
  const pages = {
    // Only what the designs use; add a page here to photograph more.
    inbox: "/inbox", chat: `/inbox?c=${seed.conversation}`, automation: `/automations/${seed.automation}`,
    contact: `/contacts/${seed.contact}`, campaign: "/campaigns",
  };
  for (const [kind, view] of Object.entries({ m: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, d: { viewport: { width: 1180, height: 800 }, deviceScaleFactor: 2 } })) {
    const context = await browser.newContext({ ...view, colorScheme: "light", locale: lang === "tr" ? "tr-TR" : "en-GB", timezoneId: "Europe/Istanbul", storageState: join(state, `state-${lang}.json`) });
    await Promise.all(Object.entries(pages).filter(([n]) => (!only || only.includes(n)) && (kind === "m" || n === "chat")).map(async ([name, path]) => {
      const page = await context.newPage();
      try {
        await page.goto(`http://${seed.host}${path}`, { waitUntil: "load", timeout: 40000 });
        await page.waitForTimeout(3500);
        if (name === "campaign") {
          await page.goto(await page.getByRole("link", { name: /^(Spring collection|Bahar koleksiyonu)$/ }).first().evaluate((a) => `${a.href}/edit`));
          await page.waitForTimeout(3000);
          for (let i = 0; i < 4; i++) { await page.getByRole("button", { name: /^(Next|İleri|Sonraki)$/ }).click(); await page.waitForTimeout(1500); }
          await page.waitForTimeout(3000);
          await page.getByText(/^(Who receives this message|Bu mesajı kimler alacak)/).first().evaluate((x) => { x.scrollIntoView({ block: "start" }); (document.scrollingElement ?? document.body).scrollBy(0, -90); });
          await page.waitForTimeout(500);
        }
        if (name === "automation" && kind === "m") { await page.locator("button:has(svg.lucide-maximize-2)").first().click({ timeout: 4000 }); await page.waitForTimeout(1500); }
        // Numbers are shown masked, notices of the test stack are hidden.
        await page.evaluate(() => {
          const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n; (n = walk.nextNode()); ) n.nodeValue = n.nodeValue.replace(/\+?90[\d ]{10,16}|\+\d[\d ()]{8,16}\d/g, "+90 5** *** 107");
          document.querySelectorAll("input").forEach((x) => { if (/^\+\d{8,}/.test(x.value)) x.value = "+90 5** *** 107"; });
          document.querySelectorAll("[data-sonner-toaster], nextjs-portal").forEach((x) => x.remove());
        });
        await page.screenshot({ path: join(out, kind === "m" ? `${name}.png` : `${name}-wide.png`), animations: "disabled" });
      } catch (e) { console.log(lang, kind, name, String(e).slice(0, 200)); }
      await page.close();
    }));
    await context.close();
  }
}
await browser.close();
