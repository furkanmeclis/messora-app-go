// How fast the panel's inbox stays while a campaign brings in replies:
// opens unread conversations one after another in a real browser and prints
// the time from the click until the thread is on the screen, the API's
// requests (from its log), long tasks and memory. How to run it, and the
// results: docs/PERFORMANCE.md, "Gelen kutusu".
//
//   node loadtest/inbox/measure.mjs
//
// Needs a throw-away stack of scripts/e2e.sh (KEEP_STACK=1) and Playwright.
// Env: E2E_PROJECT, E2E_BASE_URL, EMAIL, PASSWORD, RATE (replies per
// second), OPENS, PAUSE (ms between a shown thread and the next click),
// WARM (seconds the inbox is open before the first click), SEED=0 to keep
// the data, MBIT (a slow line of that many Mbit/s with 80 ms delay), IMAGE=1
// (every conversation has a template with the same 2 MB header picture; EMAIL
// needs the right to upload files), TABS (further tabs of the same session
// with the inbox open; they share its request limit).
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium } = createRequire(
    new URL("../../apps/web/package.json", import.meta.url),
)("@playwright/test");

const PROJECT = process.env.E2E_PROJECT ?? "messora-e2e";
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:8090";
const EMAIL = process.env.EMAIL ?? "ari@example.com";
const PASSWORD = process.env.PASSWORD ?? "Another-strong-pass-73"; // gitleaks:allow (throw-away test stack)
const RATE = Number(process.env.RATE ?? 4);
const OPENS = Number(process.env.OPENS ?? 20);
const PAUSE = Number(process.env.PAUSE ?? 800);
const WARM = Number(process.env.WARM ?? 15);

const PSQL = [
    "exec",
    "-i",
    `${PROJECT}-postgres-1`,
    "sh",
    "-c",
    'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
];
const file = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (process.env.SEED !== "0")
    execFileSync("docker", PSQL, {
        input: file("seed.sql"),
        stdio: ["pipe", "ignore", "inherit"],
    });

/** The API's requests since `since` that the panel made for people. */
function apiLog(since) {
    // No shell: the project's name is one argument, whatever it holds.
    const { stdout, stderr } = spawnSync(
        "docker",
        ["logs", "--since", since, `${PROJECT}-messora-api-1`],
        { encoding: "utf8", maxBuffer: 1 << 28 },
    );
    const out = stdout + stderr;
    return out.split("\n").flatMap((l) => {
        try {
            const e = JSON.parse(l);
            return e.msg === "http request" &&
                !/\/status|healthz|readyz/.test(e.route)
                ? [e]
                : [];
        } catch {
            return [];
        }
    });
}

const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ["--no-sandbox", "--js-flags=--expose-gc"],
});
const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => {
        for (const e of l.getEntries())
            window.__long.push([e.startTime, e.duration]);
    }).observe({ type: "longtask" });
});
await page.goto(BASE + "/login");
await page.locator("input[type=email]").fill(EMAIL);
await page.locator("input[type=password]").fill(PASSWORD);
await page.locator("button[type=submit]").first().click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"));
if (process.env.IMAGE === "1") {
    // Noise does not compress: about 2 MB of PNG.
    const asset = await page.evaluate(async () => {
        const c = new OffscreenCanvas(720, 720);
        const x = c.getContext("2d");
        const d = x.createImageData(720, 720);
        for (let i = 0; i < d.data.length; i += 65536)
            crypto.getRandomValues(d.data.subarray(i, i + 65536));
        for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
        x.putImageData(d, 0, 0);
        const body = await c.convertToBlob({ type: "image/png" });
        const r = await fetch(
            "/bff/library-upload?filename=load.png&visibility=team",
            {
                method: "POST",
                body,
                headers: { "Content-Type": "image/png" },
            },
        );
        const { data, error } = await r.json();
        if (!data) throw new Error(JSON.stringify(error));
        return { id: data.id, bytes: body.size };
    });
    console.error(`header picture: ${asset.bytes} bytes`);
    const snapshot = JSON.stringify({
        version: 1,
        source: "sent",
        name: "load_offer_1",
        language: "en",
        category: "MARKETING",
        header: { format: "IMAGE", media: { asset_id: asset.id } },
        body: { text: "An invented offer.", raw_text: "An invented offer." },
    });
    execFileSync("docker", PSQL, {
        stdio: ["pipe", "ignore", "inherit"],
        input: `
        UPDATE messages SET type = 'template', template_snapshot = '${snapshot}'
        WHERE wamid LIKE 'wamid.load-+90500100%-19'`,
    });
}
await page.goto(BASE + "/inbox");
await page.getByTestId("conversation-item").first().waitFor();

const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");
if (process.env.MBIT) {
    const bytes = (Number(process.env.MBIT) * 1e6) / 8;
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 80,
        downloadThroughput: bytes,
        uploadThroughput: bytes,
    });
}
async function memory() {
    await page.evaluate(() => window.gc?.());
    const { metrics } = await cdp.send("Performance.getMetrics");
    const of = (n) => metrics.find((m) => m.name === n).value;
    return {
        heapMB: +(of("JSHeapUsedSize") / 1e6).toFixed(1),
        nodes: of("Nodes"),
        listeners: of("JSEventListeners"),
    };
}

// All of them count as visible: the worst case.
const tabs = [];
for (let i = 1; i < Number(process.env.TABS ?? 1); i++) {
    const tab = await context.newPage();
    await tab.goto(BASE + "/inbox");
    tabs.push(tab);
}
// A tab behind others is painted once a second only.
await page.bringToFront();
const traffic = spawn("docker", PSQL, { stdio: ["pipe", "ignore", "inherit"] });
traffic.stdin.write(`${file("traffic.sql").trimEnd()} \\watch i=${1 / RATE}\n`);
await sleep(WARM * 1000);

const before = await memory();
const started = new Date().toISOString();
const from = await page.evaluate(() => performance.now());
let browserRequests = 0;
page.on("request", (r) =>
    r.url().startsWith(BASE) && !/_next\/static/.test(r.url())
        ? browserRequests++
        : 0,
);

const done = [];
/** Clicks the first unread conversation not opened yet; its name. */
const click = () =>
    page.evaluate((done) => {
        for (const a of document.querySelectorAll(
            "[data-testid=conversation-item]",
        )) {
            const id = new URL(a.href).searchParams.get("c");
            if (
                done.includes(id) ||
                !a.querySelector("[data-testid=unread-count]")
            )
                continue;
            const name = /Customer \d{4}/.exec(a.textContent)[0];
            window.__clicked = performance.now();
            a.click();
            return { id, name };
        }
        return null;
    }, done);
/** ms from the last click until the thread of `name` is painted. */
const shown = (name) =>
    page.evaluate(
        (name) =>
            new Promise((resolve) => {
                const look = () => {
                    const title = document.querySelector(
                        "[data-testid=thread-title]",
                    )?.textContent;
                    if (
                        title?.includes(name) &&
                        document.querySelector(
                            "[data-testid=thread] [data-testid=message]",
                        )
                    )
                        return requestAnimationFrame(() =>
                            resolve(performance.now() - window.__clicked),
                        );
                    if (performance.now() - window.__clicked > 60_000)
                        return resolve(60_000);
                    requestAnimationFrame(look);
                };
                look();
            }),
        name,
    );

const times = [];
for (let i = 0; i < OPENS; i++) {
    const c = await click();
    if (!c) break;
    done.push(c.id);
    times.push(Math.round(await shown(c.name)));
    await sleep(PAUSE);
}
const seconds = (Date.now() - Date.parse(started)) / 1000;
const log = apiLog(started);
const long = (await page.evaluate(() => window.__long))
    .filter(([at]) => at >= from)
    .map(([, d]) => d);
const after = await memory();

// Now without waiting for any of them: only the last one counts.
let last;
for (let i = 0; i < 10; i++) {
    const c = await click();
    if (!c) break;
    done.push(c.id);
    last = c;
    await sleep(150);
}
const fast = last ? Math.round(await shown(last.name)) : null;

traffic.kill();
let errorPages = 0;
for (const p of [page, ...tabs])
    if ((await p.getByTestId("conversation-item").count()) === 0) errorPages++;
await browser.close();
// A stopped psql leaves its statement loop in the container.
execFileSync("docker", PSQL, {
    input: "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query LIKE '%pg_temp.reply()%' AND pid <> pg_backend_pid()",
});

const pct = (xs, p) =>
    [...xs].sort((a, b) => a - b)[
        Math.min(xs.length - 1, Math.ceil(xs.length * p) - 1)
    ];
const by = {};
for (const e of log) by[e.route] = (by[e.route] ?? 0) + 1;
console.log(
    JSON.stringify(
        {
            opens: times.length,
            times,
            p50: pct(times, 0.5),
            p95: pct(times, 0.95),
            max: Math.max(...times),
            fastSwitchLastShown: fast,
            seconds: +seconds.toFixed(1),
            apiRequests: log.length,
            apiPerMinute: Math.round((log.length / seconds) * 60),
            apiRefused429: log.filter((e) => e.status === 429).length,
            apiP50ms: pct(
                log.map((e) => e.duration_ms),
                0.5,
            ),
            apiP95ms: pct(
                log.map((e) => e.duration_ms),
                0.95,
            ),
            tabs: tabs.length + 1,
            tabsWithoutList: errorPages,
            browserRequests,
            longTasks: long.length,
            longTaskMs: Math.round(long.reduce((a, b) => a + b, 0)),
            longestTaskMs: Math.round(Math.max(0, ...long)),
            memoryBefore: before,
            memoryAfter: after,
            routes: Object.entries(by)
                .sort((a, b) => b[1] - a[1])
                .slice(0, Number(process.env.ROUTES ?? 12)),
        },
        null,
        1,
    ),
);
