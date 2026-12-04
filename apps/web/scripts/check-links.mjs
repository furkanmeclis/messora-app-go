#!/usr/bin/env node
// Static link check of the app (no broken links).
//
//   node scripts/check-links.mjs [--site-dist ../website/dist]
//
// 1. Every internal link in the source — href="/…", href: '/…', <Link>,
//    router.push/replace('/…'), redirect('/…') — names a route of the App
//    Router (src/app, route groups dropped, [param] matching any segment;
//    files under src/app/platform-admin resolve against the admin host's
//    routes). Template literals count: `/campaigns/${id}` must match
//    /campaigns/[id].
// 2. Every link to the marketing site (https://messora.tech/…, literal or
//    from legalLinks() in src/lib/auth/contracts.ts) is a page of the built
//    website (apps/website/dist, `npm run build` there) and its #anchor exists.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const appDir = join(root, 'src/app');
const args = process.argv.slice(2);
const siteDist = (() => {
    const i = args.indexOf('--site-dist');
    return i >= 0 ? args[i + 1] : join(root, '../website/dist');
})();

async function walk(dir) {
    const out = [];
    for (const e of await readdir(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) out.push(...(await walk(p)));
        else out.push(p);
    }
    return out;
}

// ── Routes from the App Router tree ─────────────────────────────────────────
const files = await walk(join(root, 'src'));
const routeFiles = files.filter(
    (f) => f.startsWith(appDir) && /[/\\](page|route)\.tsx?$/.test(f),
);
const toSegments = (f) =>
    relative(appDir, f)
        .split(sep)
        .slice(0, -1)
        .filter(
            (s) =>
                !/^\(.*\)$/.test(s) && !s.startsWith('@') && !s.startsWith('_'),
        );
const main = [];
const admin = [];
for (const f of routeFiles) {
    const segs = toSegments(f);
    if (segs[0] === 'platform-admin') admin.push(segs.slice(1));
    else main.push(segs);
}

function matches(route, path) {
    const segs = path.split('/').filter(Boolean);
    for (let i = 0; i < route.length; i++) {
        const r = route[i];
        if (/^\[\[?\.\.\./.test(r))
            return r.startsWith('[[') || i < segs.length; // catch-all
        if (i >= segs.length) return false;
        if (r.startsWith('[')) continue;
        if (segs[i] !== '*' && segs[i] !== r) return false;
        if (segs[i] === '*' && !r.startsWith('[')) return false;
    }
    return route.length === segs.length;
}
const exists = (routes, path) => routes.some((r) => matches(r, path));

// ── Internal links in the source ───────────────────────────────────────────
const LINK =
    /(?:href|push|replace|redirect)\s*(?:=|:|\()\s*\{?\s*(['"`])(\/[^'"`]*)\1/g;
const errors = [];
const sources = files.filter(
    (f) => /\.(tsx?|mjs)$/.test(f) && !/\.test\.ts$|schema\.d\.ts$/.test(f),
);
const siteLinks = new Map(); // url → first file
let checkedInternal = 0;
for (const f of sources) {
    const text = await readFile(f, 'utf8');
    const rel = relative(root, f);
    for (const m of text.matchAll(LINK)) {
        let p = m[2];
        if (m[1] === '`') p = p.replace(/\$\{[^}]*\}/g, '*');
        p = p.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
        // Protocol-relative URLs leave the app; /api/v1 is the Go API and
        // /docs/api and /docs/partner the API references (apps/docs), all
        // behind the same edge.
        if (
            p.startsWith('//') ||
            p.startsWith('/api/v1') ||
            /^\/docs\/(api|partner)(\/|$)/.test(p)
        )
            continue;
        const inAdmin = f.startsWith(join(appDir, 'platform-admin'));
        const ok = inAdmin
            ? exists(admin, p) || exists(main, p)
            : exists(main, p) || (!f.startsWith(appDir) && exists(admin, p));
        checkedInternal++;
        if (!ok) errors.push(`${rel}: link to ${m[2]} matches no route`);
    }
    for (const m of text.matchAll(
        /https:\/\/messora\.tech(\/[^'"`\s)<>]*)?/g,
    )) {
        if (/\$\{/.test(m[0])) continue;
        if (!siteLinks.has(m[0])) siteLinks.set(m[0], rel);
    }
}

// The Go side links to the site too (e-mail footers, docs for Meta's app
// settings): the same check for its sources and the docs.
const SITE_URL_RE = /https:\/\/messora\.tech(\/[^'"`\s)<>|,]*)?/g;
for (const dir of ['../backend/internal', '../../docs', '../backend/cmd']) {
    let list = [];
    try {
        list = await walk(join(root, dir));
    } catch {
        continue;
    }
    for (const f of list) {
        if (
            !/\.(go|html|txt|md)$/.test(f) ||
            /_test\.go$|[/\\]testdata[/\\]/.test(f)
        )
            continue;
        const text = await readFile(f, 'utf8');
        for (const m of text.matchAll(SITE_URL_RE)) {
            const url = m[0].replace(/[.:;]+$/, '');
            if (!siteLinks.has(url)) siteLinks.set(url, relative(root, f));
        }
    }
}

// legalLinks() builds its URLs from SITE_URL: evaluate it.
const contracts = await import(join(root, 'src/lib/auth/contracts.ts'));
for (const locale of ['tr', 'en', 'de', 'fr', 'it', 'es']) {
    for (const url of Object.values(contracts.legalLinks(locale)))
        siteLinks.set(url, `legalLinks('${locale}')`);
}
// The help center and the articles the panel links to (src/lib/help.ts).
const help = await import(join(root, 'src/lib/help.ts'));
for (const locale of ['tr', 'en']) {
    siteLinks.set(
        help.helpLink(help.HELP_CENTER_URL, locale),
        `helpLink('${locale}')`,
    );
    for (const a of help.HELP_ARTICLES)
        siteLinks.set(
            help.helpLink(help.HELP_CENTER_URL, locale, a),
            `HELP_ARTICLES '${a}' (${locale})`,
        );
}

// ── Links to the marketing site ────────────────────────────────────────────
let checkedSite = 0;
try {
    await stat(siteDist);
    for (const [url, from] of siteLinks) {
        const u = new URL(url);
        if (u.pathname === '/' && !u.hash) continue;
        const path = decodeURIComponent(u.pathname).replace(/\/+$/, '');
        const candidates = [
            join(siteDist, path, 'index.html'),
            join(siteDist, `${path}.html`),
        ];
        let html = null;
        for (const c of candidates) {
            try {
                html = await readFile(c, 'utf8');
                break;
            } catch {
                /* next */
            }
        }
        if (html === null && !/\.(png|svg|ico|xml|txt)$/.test(path)) {
            errors.push(`${from}: ${url} is not a page of the website`);
            continue;
        }
        const frag = u.hash.slice(1);
        if (
            frag &&
            html &&
            !new RegExp(
                `\\s(?:id|name)="${frag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`,
            ).test(html)
        ) {
            errors.push(`${from}: ${url} — no #${frag} on that page`);
        }
        checkedSite++;
    }
} catch {
    errors.push(
        `website build not found at ${siteDist}: run \`npm ci && npm run build\` in website/ (or pass --site-dist)`,
    );
}

for (const e of errors) console.error(`error: ${e}`);
console.log(
    `check-links: ${routeFiles.length} routes, ${sources.length} files, ${checkedInternal} internal links, ${checkedSite} website links, ${errors.length} errors`,
);
process.exitCode = errors.length ? 1 : 0;
