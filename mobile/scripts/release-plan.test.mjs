// node --test scripts/
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { matchingBuilds, planRelease, toOutputs } from './release-plan.mjs';

const FP = 'a'.repeat(40);
const OLD = 'b'.repeat(40);

const build = (over) => ({
    id: 'build-1',
    platform: 'ANDROID',
    status: 'FINISHED',
    runtimeVersion: FP,
    channel: 'preview',
    ...over,
});

const base = (over = {}) => ({
    ref: 'refs/heads/mobile',
    expoToken: true,
    iosEnabled: false,
    playFirstReleaseDone: false,
    android: { fingerprint: FP, builds: [] },
    ios: { fingerprint: FP, builds: [] },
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
                builds: [build({ runtimeVersion: OLD })],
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

test('a running build with the same fingerprint is not started twice', () => {
    const plan = planRelease(
        base({
            android: {
                fingerprint: FP,
                builds: [build({ status: 'IN_PROGRESS' })],
            },
        }),
    );
    assert.equal(plan.android.action, 'skip');
    assert.match(plan.android.reason, /already running/);
});

test('fingerprint fields of every build shape are recognised', () => {
    for (const shape of [
        { runtimeVersion: FP },
        { fingerprintHash: FP, runtimeVersion: undefined },
        { fingerprint: { hash: FP }, runtimeVersion: undefined },
    ]) {
        const { finished } = matchingBuilds([build(shape)], 'android', FP);
        assert.equal(finished.length, 1, JSON.stringify(shape));
    }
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

    const uploaded = planRelease(
        base({
            iosEnabled: true,
            ios: {
                fingerprint: FP,
                builds: [build({ platform: 'IOS', channel: null })],
            },
        }),
    );
    assert.equal(uploaded.ios.action, 'update');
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
        '--expo-token',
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
});
