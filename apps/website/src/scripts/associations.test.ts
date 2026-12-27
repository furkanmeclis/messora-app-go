// node --test src/scripts/associations.test.ts
// The mobile app's passkey files (server/associations.mjs), also as served.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
// @ts-ignore: a plain ES module of the site's server, without types
import { associations } from '../../server/associations.mjs';

const AASA = '/.well-known/apple-app-site-association';
const LINKS = '/.well-known/assetlinks.json';
const CERT = Array(32).fill('AB').join(':');
const ENV = {
  MOBILE_APPLE_APP_IDS: 'ABCDE12345.tech.example.app, nonsense',
  MOBILE_ANDROID_PACKAGE: 'tech.example.app',
  MOBILE_ANDROID_CERT_SHA256: `${'ab'.repeat(32)} ${CERT},too-short`,
};

test('both files come from the environment, wrong values dropped', () => {
  const files = associations(ENV);
  assert.deepEqual(JSON.parse(files[AASA]), { webcredentials: { apps: ['ABCDE12345.tech.example.app'] } });
  assert.deepEqual(JSON.parse(files[LINKS]), [{
    relation: ['delegate_permission/common.get_login_creds'],
    target: { namespace: 'android_app', package_name: 'tech.example.app', sha256_cert_fingerprints: [CERT] },
  }]);
});

test('nothing configured: no files', () => {
  assert.deepEqual(associations({}), { [AASA]: null, [LINKS]: null });
});

// The site is not built yet when the unit tests run in CI.
const DIST = mkdtempSync(join(tmpdir(), 'messora-site-'));
writeFileSync(join(DIST, '404.html'), 'not found');

async function serve(env: Record<string, string>, fn: (base: string) => Promise<void>) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, [fileURLToPath(new URL('../../server/server.mjs', import.meta.url))], {
    env: { PATH: process.env.PATH, PORT: String(port), DIST_DIR: DIST, PLANS_API_URL: 'off', COMPANY_API_URL: 'off', PARTNER_API_URL: 'off', ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    await new Promise<void>((resolve, reject) => {
      child.stdout.on('data', (line) => String(line).includes('"listen"') && resolve());
      child.on('exit', () => reject(new Error('the server did not start')));
    });
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    if (child.exitCode === null) {
      child.kill();
      await once(child, 'exit');
    }
  }
}

test('the server answers them as JSON, 200 and without a redirect', async () => {
  await serve(ENV, async (base) => {
    for (const path of [AASA, LINKS]) {
      const res = await fetch(base + path, { redirect: 'manual' });
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get('content-type'), 'application/json', path);
      assert.ok(await res.json());
    }
  });
  await serve({}, async (base) => {
    const policy = (await fetch(base + '/')).headers.get('permissions-policy') ?? '';
    assert.match(policy, /publickey-credentials-get=\(\)/);
    assert.match(policy, /publickey-credentials-create=\(\)/);
    for (const path of [AASA, LINKS]) assert.equal((await fetch(base + path)).status, 404, path);
  });
});
