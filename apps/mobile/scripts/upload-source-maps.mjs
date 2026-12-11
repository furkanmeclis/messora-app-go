#!/usr/bin/env node
// Uploads the JavaScript source maps of a release to Messora
// (`PUT /api/v1/mobile/source-maps`), so the admin panel can show readable
// stack traces for the app's own error reports. docs/MOBILE.md "Error reports".
//
//   OTA update (GitHub workflow, after `eas update --json > update.json`):
//     node scripts/upload-source-maps.mjs update --json update.json [--dist dist]
//   EAS build (package.json "eas-build-on-success"):
//     node scripts/upload-source-maps.mjs eas-build
//   One embedded bundle (Xcode Cloud, ci_post_xcodebuild.sh):
//     node scripts/upload-source-maps.mjs build --platform ios \
//       --map path/main.jsbundle.map --app-version 1.0.1 --build-number 45
//
// The token is MESSORA_SOURCEMAP_TOKEN (admin panel → Mobile app → Errors →
// Source maps → New upload token); MESSORA_SOURCEMAP_URL overrides the server
// (default https://app.messora.tech). A missing token, map or failed upload
// only prints a warning: a release never fails because of its source maps.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const DEFAULT_URL = 'https://app.messora.tech';
const PLATFORMS = new Set(['ios', 'android']);

/** Parses `--name value` pairs after the mode. */
export function parseArgs(argv) {
    const [mode, ...rest] = argv;
    const args = {};
    for (let i = 0; i < rest.length; i += 1) {
        const key = rest[i];
        if (!key.startsWith('--')) continue;
        const next = rest[i + 1];
        if (next === undefined || next.startsWith('--')) {
            args[key.slice(2)] = 'true';
        } else {
            args[key.slice(2)] = next;
            i += 1;
        }
    }
    return { mode, args };
}

/** The query string of one upload; update_id only for OTA bundles. */
export function uploadQuery({ platform, appVersion, buildNumber, updateId }) {
    const query = new URLSearchParams({ platform, app_version: appVersion });
    if (buildNumber) query.set('build_number', String(buildNumber));
    if (updateId) query.set('update_id', updateId);
    return query.toString();
}

/** `eas update --json` lists one update per platform; keep those we know. */
export function updatesFromJson(text) {
    const start = text.indexOf('[');
    if (start < 0) return [];
    let list;
    try {
        list = JSON.parse(text.slice(start));
    } catch {
        return [];
    }
    if (!Array.isArray(list)) return [];
    return list
        .filter(
            (u) => u && typeof u.id === 'string' && PLATFORMS.has(u.platform),
        )
        .map((u) => ({ id: u.id, platform: u.platform }));
}

/** The source map `expo export --dump-sourcemap` wrote for a platform. */
export function findExportMap(distDir, platform) {
    const dir = join(distDir, '_expo', 'static', 'js', platform);
    if (!existsSync(dir)) return null;
    const maps = readdirSync(dir)
        .filter((name) => name.endsWith('.map'))
        .map((name) => join(dir, name))
        .sort((a, b) => statSync(b).size - statSync(a).size);
    return maps[0] ?? null;
}

/** versionName and versionCode from the generated android/app/build.gradle. */
export function androidVersion(gradle) {
    const name = /versionName\s+["']([^"']+)["']/.exec(gradle)?.[1];
    const code = /versionCode\s+(\d+)/.exec(gradle)?.[1];
    return name && code ? { appVersion: name, buildNumber: code } : null;
}

function appVersionFromConfig(appDir) {
    const config = readFileSync(join(appDir, 'app.config.ts'), 'utf8');
    return /\bversion:\s*'([^']+)'/.exec(config)?.[1] ?? null;
}

async function upload({ file, query, token, baseUrl, fetchFn = fetch }) {
    const body = gzipSync(readFileSync(file));
    const url = `${baseUrl.replace(/\/+$/, '')}/api/v1/mobile/source-maps?${query}`;
    const res = await fetchFn(url, {
        method: 'PUT',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Content-Encoding': 'gzip',
        },
        body,
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status} ${text.slice(0, 200)}`);
    }
}

/** Builds the list of uploads for a mode; exported for the tests. */
export function plan(mode, args, appDir, env = process.env) {
    if (mode === 'update') {
        if (!args.json || !existsSync(args.json))
            return { error: 'no eas update JSON' };
        const appVersion = args['app-version'] ?? appVersionFromConfig(appDir);
        const dist = args.dist ?? join(appDir, 'dist');
        const updates = updatesFromJson(readFileSync(args.json, 'utf8'));
        if (updates.length === 0)
            return { error: 'the eas update JSON lists no updates' };
        return {
            uploads: updates.map((u) => ({
                file: findExportMap(dist, u.platform),
                query: uploadQuery({
                    platform: u.platform,
                    appVersion,
                    updateId: u.id,
                }),
            })),
        };
    }
    if (mode === 'eas-build') {
        const platform = env.EAS_BUILD_PLATFORM;
        if (platform !== 'android') {
            // iOS release binaries are built by Xcode Cloud, which uploads its own map.
            return {
                uploads: [],
                note: `EAS build for ${platform ?? 'unknown platform'}: nothing to upload`,
            };
        }
        const gradle = join(appDir, 'android', 'app', 'build.gradle');
        const version = existsSync(gradle)
            ? androidVersion(readFileSync(gradle, 'utf8'))
            : null;
        if (!version)
            return {
                error: 'versionName/versionCode not found in android/app/build.gradle',
            };
        const file = join(
            appDir,
            'android/app/build/generated/sourcemaps/react/release/index.android.bundle.map',
        );
        return {
            uploads: [{ file, query: uploadQuery({ platform, ...version }) }],
        };
    }
    if (mode === 'build') {
        if (
            !PLATFORMS.has(args.platform) ||
            !args.map ||
            !args['app-version']
        ) {
            return { error: 'build needs --platform, --map and --app-version' };
        }
        return {
            uploads: [
                {
                    file: args.map,
                    query: uploadQuery({
                        platform: args.platform,
                        appVersion: args['app-version'],
                        buildNumber: args['build-number'],
                    }),
                },
            ],
        };
    }
    return {
        error: `unknown mode ${mode ?? '(none)'}: use update, eas-build or build`,
    };
}

async function main() {
    const appDir = fileURLToPath(new URL('..', import.meta.url));
    const { mode, args } = parseArgs(process.argv.slice(2));
    const token = process.env.MESSORA_SOURCEMAP_TOKEN;
    const baseUrl = process.env.MESSORA_SOURCEMAP_URL || DEFAULT_URL;
    const result = plan(mode, args, appDir);
    if (result.error) {
        console.warn(`› source maps: ${result.error}; skipped`);
        return;
    }
    if (result.note) console.log(`› source maps: ${result.note}`);
    if (!token) {
        console.warn(
            '› source maps: MESSORA_SOURCEMAP_TOKEN is not set; skipped',
        );
        return;
    }
    for (const { file, query } of result.uploads) {
        if (!file || !existsSync(file)) {
            console.warn(`› source maps: no map for ${query}; skipped`);
            continue;
        }
        try {
            await upload({ file, query, token, baseUrl });
            console.log(`› source maps: uploaded ${file} (${query})`);
        } catch (err) {
            console.warn(
                `› source maps: upload for ${query} failed: ${err.message}`,
            );
        }
    }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    main().catch((err) => {
        console.warn(`› source maps: ${err.message}`);
    });
}
