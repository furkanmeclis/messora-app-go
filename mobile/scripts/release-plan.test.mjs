// node --test scripts/
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
    matchingBuilds,
    parseFingerprints,
    planRelease,
    toOutputs,
} from './release-plan.mjs';

const FP = 'a'.repeat(40);
const OLD = 'b'.repeat(40);

// The shape `eas build:list --json` prints (eas-cli 27.11, BuildFragment).
const build = (over) => ({
    id: 'build-1',
    platform: 'ANDROID',
    status: 'FINISHED',
    fingerprint: { id: 'fp-1', hash: FP },
    runtime: { id: 'rt-1', version: FP },
    updateChannel: { id: 'ch-1', name: 'preview' },
    buildProfile: 'preview',
    ...over,
});
const withFingerprint = (hash) => ({
    fingerprint: { id: 'fp-2', hash },
    runtime: { id: 'rt-2', version: hash },
});

const base = (over = {}) => ({
    ref: 'refs/heads/mobile',
    expoToken: true,
    iosEnabled: false,
    playFirstReleaseDone: false,
    android: { fingerprint: FP, builds: [] },
    ios: { fingerprint: FP, binaries: [] },
    ...over,
});

test('mobile ships to preview, main to production, other branches nothing', () => {
    assert.equal(planRelease(base()).channel, 'preview');
    assert.equal(planRelease(base()).profile, 'preview');
    const main = planRelease(base({ ref: 'refs/heads/main' }));
    assert.equal(main.channel, 'production');
    assert.equal(main.profile, 'production');
    const other = planRelease(base({ ref: 'refs/heads/phase-18' }));
    assert.equal(other.android.action, 'skip');
    assert.equal(other.ios.action, 'skip');
    assert.equal(other.channel, '');
});

test('unchanged fingerprint → OTA update', () => {
    const plan = planRelease(
        base({ android: { fingerprint: FP, builds: [build()] } }),
    );
    assert.equal(plan.android.action, 'update');
    assert.equal(plan.android.submit, false);
});

test('changed fingerprint → native build', () => {
    const plan = planRelease(
        base({
            android: {
                fingerprint: FP,
                builds: [build(withFingerprint(OLD))],
            },
        }),
    );
    assert.equal(plan.android.action, 'build');
});

test('no build at all yet → native build', () => {
    assert.equal(planRelease(base()).android.action, 'build');
});

test('failed or cancelled builds do not count as released', () => {
    for (const status of ['ERRORED', 'CANCELED']) {
        const plan = planRelease(
            base({ android: { fingerprint: FP, builds: [build({ status })] } }),
        );
        assert.equal(plan.android.action, 'build', status);
    }
});

test('a running build with the same fingerprint gets this commit as an OTA, not a second build', () => {
    for (const status of ['NEW', 'IN_QUEUE', 'IN_PROGRESS']) {
        const plan = planRelease(
            base({
                android: { fingerprint: FP, builds: [build({ status })] },
            }),
        );
        // The running build holds the previous commit's JS; skipping would
        // leave this commit unshipped until the next push.
        assert.equal(plan.android.action, 'update', status);
        assert.equal(plan.android.submit, false, status);
        assert.match(plan.android.reason, /still running/, status);
    }
});

test('fingerprint fields of every build shape are recognised', () => {
    const none = {
        fingerprint: undefined,
        runtime: undefined,
    };
    for (const shape of [
        {},
        { ...none, fingerprint: { hash: FP } },
        { ...none, runtime: { version: FP } },
        { ...none, fingerprintHash: FP },
        { ...none, runtimeVersion: FP },
    ]) {
        const { finished } = matchingBuilds(
            [build(shape)],
            'android',
            FP,
            'preview',
        );
        assert.equal(finished.length, 1, JSON.stringify(shape));
    }
});

test('a build for another channel does not count as released', () => {
    const preview = build();
    const main = planRelease(
        base({
            ref: 'refs/heads/main',
            android: { fingerprint: FP, builds: [preview] },
        }),
    );
    assert.equal(main.android.action, 'build');

    for (const other of [
        build({ updateChannel: null }),
        build({ status: 'IN_PROGRESS', updateChannel: { name: 'production' } }),
    ]) {
        const plan = planRelease(
            base({ android: { fingerprint: FP, builds: [other] } }),
        );
        assert.equal(plan.android.action, 'build', JSON.stringify(other));
    }

    const production = planRelease(
        base({
            ref: 'refs/heads/main',
            android: {
                fingerprint: FP,
                builds: [build({ updateChannel: { name: 'production' } })],
            },
        }),
    );
    assert.equal(production.android.action, 'update');
});

test('another platform’s build does not satisfy Android', () => {
    const plan = planRelease(
        base({
            android: { fingerprint: FP, builds: [build({ platform: 'IOS' })] },
        }),
    );
    assert.equal(plan.android.action, 'build');
});

test('without EXPO_TOKEN everything skips cleanly', () => {
    const plan = planRelease(base({ expoToken: false, iosEnabled: true }));
    assert.equal(plan.android.action, 'skip');
    assert.equal(plan.ios.action, 'skip');
});

test('Play submit waits for the first manual upload', () => {
    const before = planRelease(base({ ref: 'refs/heads/main' }));
    assert.equal(before.android.action, 'build');
    assert.equal(before.android.submit, false);
    assert.match(before.android.submitSkipReason, /PLAY_FIRST_RELEASE_DONE/);

    const after = planRelease(
        base({ ref: 'refs/heads/main', playFirstReleaseDone: true }),
    );
    assert.equal(after.android.submit, true);
});

test('preview builds are never submitted to Play', () => {
    const plan = planRelease(base({ playFirstReleaseDone: true }));
    assert.equal(plan.android.action, 'build');
    assert.equal(plan.android.submit, false);
});

test('iOS skips until Apple approval, then follows Xcode Cloud binaries', () => {
    assert.equal(planRelease(base()).ios.action, 'skip');
    assert.match(planRelease(base()).ios.reason, /IOS_RELEASES_ENABLED/);

    const none = planRelease(base({ iosEnabled: true }));
    assert.equal(none.ios.action, 'xcode-cloud');

    const shipped = planRelease(
        base({
            iosEnabled: true,
            ios: { fingerprint: FP, binaries: [OLD, FP] },
        }),
    );
    assert.equal(shipped.ios.action, 'update');

    // The list is per channel: only older production binaries → build.
    const changed = planRelease(
        base({
            ref: 'refs/heads/main',
            iosEnabled: true,
            ios: { fingerprint: FP, binaries: [OLD] },
        }),
    );
    assert.equal(changed.ios.action, 'xcode-cloud');
    assert.match(changed.ios.reason, /"production"/);
});

test('iOS fingerprint lists are space or comma separated', () => {
    assert.deepEqual(parseFingerprints(` ${FP}  ${OLD},${FP}\n`), [
        FP,
        OLD,
        FP,
    ]);
    assert.deepEqual(parseFingerprints(''), []);
    assert.deepEqual(parseFingerprints(undefined), []);
});

test('outputs are flat strings for $GITHUB_OUTPUT', () => {
    const out = toOutputs(
        planRelease(
            base({ ref: 'refs/heads/main', playFirstReleaseDone: true }),
        ),
    );
    assert.deepEqual(out, {
        channel: 'production',
        profile: 'production',
        android: 'build',
        android_submit: 'true',
        ios: 'skip',
    });
});

test('CLI writes the plan to $GITHUB_OUTPUT (and not in a dry run)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'release-plan-'));
    const builds = join(dir, 'builds.json');
    const output = join(dir, 'output');
    writeFileSync(builds, JSON.stringify([build()]));
    writeFileSync(output, '');
    const script = fileURLToPath(
        new URL('./release-plan.mjs', import.meta.url),
    );
    const args = [
        script,
        '--ref',
        'refs/heads/mobile',
        '--android-fingerprint',
        FP,
        '--android-builds',
        builds,
        '--ios-fingerprint',
        FP,
        '--ios-binaries',
        `${OLD} ${FP}`,
        '--expo-token',
        '--ios-enabled',
    ];
    const env = {
        ...process.env,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: '',
    };

    execFileSync(process.execPath, [...args, '--dry-run'], { env });
    assert.equal(readFileSync(output, 'utf8'), '');

    const stdout = execFileSync(process.execPath, args, { env }).toString();
    assert.match(stdout, /android: update/);
    assert.match(readFileSync(output, 'utf8'), /^android=update$/m);
    assert.match(readFileSync(output, 'utf8'), /^channel=preview$/m);
    assert.match(readFileSync(output, 'utf8'), /^ios=update$/m);
});
