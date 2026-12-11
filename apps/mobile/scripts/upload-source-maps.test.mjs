import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
    androidVersion,
    findExportMap,
    parseArgs,
    plan,
    updatesFromJson,
    uploadQuery,
} from './upload-source-maps.mjs';

test('parseArgs reads the mode and flag values', () => {
    assert.deepEqual(
        parseArgs(['update', '--json', 'u.json', '--dist', 'dist']),
        {
            mode: 'update',
            args: { json: 'u.json', dist: 'dist' },
        },
    );
});

test('uploadQuery adds build_number and update_id only when given', () => {
    assert.equal(
        uploadQuery({ platform: 'ios', appVersion: '1.0.1' }),
        'platform=ios&app_version=1.0.1',
    );
    assert.equal(
        uploadQuery({
            platform: 'android',
            appVersion: '1.0.1',
            buildNumber: 45,
        }),
        'platform=android&app_version=1.0.1&build_number=45',
    );
    assert.equal(
        uploadQuery({ platform: 'ios', appVersion: '1.0.1', updateId: 'u1' }),
        'platform=ios&app_version=1.0.1&update_id=u1',
    );
});

test('updatesFromJson keeps ios and android updates and skips log lines', () => {
    const text =
        'Exporting…\n' +
        JSON.stringify([
            { id: 'a', platform: 'android', group: 'g' },
            { id: 'i', platform: 'ios', group: 'g' },
            { id: 'w', platform: 'web' },
        ]);
    assert.deepEqual(updatesFromJson(text), [
        { id: 'a', platform: 'android' },
        { id: 'i', platform: 'ios' },
    ]);
    assert.deepEqual(updatesFromJson('no json here'), []);
});

test('androidVersion reads versionName and versionCode', () => {
    const gradle =
        'defaultConfig {\n  versionCode 45\n  versionName "1.0.1"\n}';
    assert.deepEqual(androidVersion(gradle), {
        appVersion: '1.0.1',
        buildNumber: '45',
    });
    assert.equal(androidVersion('nothing'), null);
});

test('update mode pairs each update with its exported map', () => {
    const dir = mkdtempSync(join(tmpdir(), 'maps-'));
    const js = join(dir, 'dist', '_expo', 'static', 'js', 'ios');
    mkdirSync(js, { recursive: true });
    writeFileSync(join(js, 'entry-abc.hbc.map'), '{"version":3}');
    writeFileSync(
        join(dir, 'update.json'),
        JSON.stringify([{ id: 'u-ios', platform: 'ios' }]),
    );
    assert.equal(findExportMap(join(dir, 'dist'), 'android'), null);
    const result = plan(
        'update',
        {
            json: join(dir, 'update.json'),
            dist: join(dir, 'dist'),
            'app-version': '1.0.1',
        },
        dir,
    );
    assert.deepEqual(result.uploads, [
        {
            file: join(js, 'entry-abc.hbc.map'),
            query: 'platform=ios&app_version=1.0.1&update_id=u-ios',
        },
    ]);
});

test('eas-build mode skips iOS and reads the Android version', () => {
    assert.deepEqual(
        plan('eas-build', {}, '/nowhere', { EAS_BUILD_PLATFORM: 'ios' })
            .uploads,
        [],
    );
    const dir = mkdtempSync(join(tmpdir(), 'gradle-'));
    mkdirSync(join(dir, 'android', 'app'), { recursive: true });
    writeFileSync(
        join(dir, 'android', 'app', 'build.gradle'),
        'versionCode 7\nversionName "1.0.1"',
    );
    const result = plan('eas-build', {}, dir, {
        EAS_BUILD_PLATFORM: 'android',
    });
    assert.equal(
        result.uploads[0].query,
        'platform=android&app_version=1.0.1&build_number=7',
    );
});

test('build mode needs platform, map and version', () => {
    assert.ok(plan('build', { platform: 'ios' }, '/').error);
    assert.ok(plan('nope', {}, '/').error);
});
