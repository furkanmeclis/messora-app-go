// Decides what a push ships to phones: an over-the-air update when a native
// binary with the same fingerprint (runtime version) already exists on the
// channel, a native build when none does, or nothing when credentials or
// approvals are missing. docs/MOBILE.md "Release flow" describes the rules.
//
//   node scripts/release-plan.mjs --ref refs/heads/mobile \
//     --android-fingerprint <hash> --android-builds builds.json \
//     --ios-fingerprint <hash> --ios-builds ios-builds.json \
//     [--expo-token] [--ios-enabled] [--play-first-release-done] [--dry-run]
//
// The decision is a pure function (planRelease) so it is unit tested
// (scripts/release-plan.test.mjs) and printed by CI as a dry run on pull
// requests. The plan is written to $GITHUB_OUTPUT when that is set.
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

/** Branch → EAS channel and build profile. Other branches release nothing. */
export const RELEASE_BRANCHES = {
    mobile: { channel: 'preview', profile: 'preview' },
    main: { channel: 'production', profile: 'production' },
};

const RUNNING = new Set(['NEW', 'IN_QUEUE', 'IN_PROGRESS', 'PENDING_CANCEL']);

/** The fingerprint a build (as `eas build:list --json` prints it) was made from. */
export function buildFingerprint(build) {
    return (
        build?.fingerprintHash ??
        build?.fingerprint?.hash ??
        build?.runtimeVersion ??
        null
    );
}

/**
 * Builds of `platform` made from `fingerprint`, split into finished and
 * still running. Errored and cancelled builds do not count: the binary
 * never shipped.
 */
export function matchingBuilds(builds, platform, fingerprint) {
    const mine = (builds ?? []).filter(
        (b) =>
            String(b.platform ?? '').toUpperCase() === platform.toUpperCase() &&
            buildFingerprint(b) === fingerprint,
    );
    const status = (b) => String(b.status ?? '').toUpperCase();
    return {
        finished: mine.filter((b) => status(b) === 'FINISHED'),
        running: mine.filter((b) => RUNNING.has(status(b))),
    };
}

/**
 * @param {object} input
 * @param {string} input.ref            git ref, e.g. refs/heads/mobile
 * @param {boolean} input.expoToken     EXPO_TOKEN is available
 * @param {boolean} input.iosEnabled    Apple credentials exist (IOS_RELEASES_ENABLED)
 * @param {boolean} input.playFirstReleaseDone  the first AAB was uploaded by hand
 * @param {{fingerprint: string, builds: object[]}} input.android
 * @param {{fingerprint: string, builds: object[]}} input.ios
 */
export function planRelease(input) {
    const branch = String(input.ref ?? '').replace(/^refs\/heads\//, '');
    const target = RELEASE_BRANCHES[branch];
    const skip = (reason) => ({ action: 'skip', reason });
    if (!target) {
        const reason = `branch "${branch || '(none)'}" does not release`;
        return {
            branch,
            channel: '',
            profile: '',
            android: { ...skip(reason), submit: false },
            ios: skip(reason),
        };
    }
    const { channel, profile } = target;

    let android;
    if (!input.expoToken) {
        android = { ...skip('EXPO_TOKEN is not set'), submit: false };
    } else {
        const fp = input.android?.fingerprint;
        const { finished, running } = matchingBuilds(
            input.android?.builds,
            'android',
            fp,
        );
        if (!fp) {
            android = { ...skip('no Android fingerprint'), submit: false };
        } else if (finished.length > 0) {
            android = {
                action: 'update',
                reason: `build ${finished[0].id ?? '?'} on "${channel}" has fingerprint ${fp}`,
                submit: false,
            };
        } else if (running.length > 0) {
            android = {
                ...skip(
                    `build ${running[0].id ?? '?'} with fingerprint ${fp} is already running`,
                ),
                submit: false,
            };
        } else {
            const store = profile === 'production';
            android = {
                action: 'build',
                reason: `no "${channel}" build has fingerprint ${fp}`,
                submit: store && Boolean(input.playFirstReleaseDone),
                submitSkipReason:
                    store && !input.playFirstReleaseDone
                        ? 'the first Play release has not been uploaded by hand yet (PLAY_FIRST_RELEASE_DONE)'
                        : store
                          ? ''
                          : 'preview builds are internal APKs, not Play releases',
            };
        }
    }

    let ios;
    if (!input.iosEnabled) {
        ios = skip(
            'iOS releases are off until Apple Developer approval (IOS_RELEASES_ENABLED)',
        );
    } else if (!input.expoToken) {
        ios = skip('EXPO_TOKEN is not set');
    } else {
        const fp = input.ios?.fingerprint;
        const { finished } = matchingBuilds(input.ios?.builds, 'ios', fp);
        if (!fp) ios = skip('no iOS fingerprint');
        else if (finished.length > 0)
            ios = {
                action: 'update',
                reason: `an iOS binary with fingerprint ${fp} was uploaded by Xcode Cloud`,
            };
        else
            ios = {
                action: 'xcode-cloud',
                reason: `no iOS binary has fingerprint ${fp}; Xcode Cloud builds this commit`,
            };
    }

    return { branch, channel, profile, android, ios };
}

/** key=value lines for $GITHUB_OUTPUT. */
export function toOutputs(plan) {
    return {
        channel: plan.channel,
        profile: plan.profile,
        android: plan.android.action,
        android_submit: String(plan.android.submit),
        ios: plan.ios.action,
    };
}

function readBuilds(path) {
    if (!path) return [];
    const text = readFileSync(path, 'utf8').trim();
    if (!text) return [];
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
}

function main() {
    const { values } = parseArgs({
        options: {
            ref: { type: 'string', default: process.env.GITHUB_REF ?? '' },
            'android-fingerprint': { type: 'string', default: '' },
            'android-builds': { type: 'string' },
            'ios-fingerprint': { type: 'string', default: '' },
            'ios-builds': { type: 'string' },
            'expo-token': { type: 'boolean', default: false },
            'ios-enabled': { type: 'boolean', default: false },
            'play-first-release-done': { type: 'boolean', default: false },
            'dry-run': { type: 'boolean', default: false },
        },
    });
    const plan = planRelease({
        ref: values.ref,
        expoToken: values['expo-token'],
        iosEnabled: values['ios-enabled'],
        playFirstReleaseDone: values['play-first-release-done'],
        android: {
            fingerprint: values['android-fingerprint'],
            builds: readBuilds(values['android-builds']),
        },
        ios: {
            fingerprint: values['ios-fingerprint'],
            builds: readBuilds(values['ios-builds']),
        },
    });

    const lines = [
        `${values['dry-run'] ? 'Dry run: ' : ''}release plan for "${plan.branch}"${plan.channel ? ` → channel "${plan.channel}"` : ''}`,
        `  android: ${plan.android.action} (${plan.android.reason})`,
    ];
    if (plan.android.action === 'build')
        lines.push(
            `  android submit: ${plan.android.submit ? 'yes, Play internal track (draft)' : `no (${plan.android.submitSkipReason})`}`,
        );
    lines.push(`  ios: ${plan.ios.action} (${plan.ios.reason})`);
    console.log(lines.join('\n'));

    if (process.env.GITHUB_OUTPUT && !values['dry-run']) {
        const out = Object.entries(toOutputs(plan))
            .map(([k, v]) => `${k}=${v}`)
            .join('\n');
        appendFileSync(process.env.GITHUB_OUTPUT, `${out}\n`);
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
        appendFileSync(
            process.env.GITHUB_STEP_SUMMARY,
            `### Mobile release plan\n\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`,
        );
    }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
