import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Content generators (scripts/content.sh; `make help-screenshots`,
 * `make meta-review-videos`), never part of the E2E suite
 * (playwright.config.ts runs ./e2e only). Light mode, 1440×900 at 1x for
 * the help center; the screencasts set their own size.
 */
export default defineConfig({
    testDir: '.',
    testMatch: '*.spec.ts',
    fullyParallel: false,
    workers: 1,
    retries: 0,
    timeout: 30 * 60_000,
    expect: { timeout: 20_000 },
    reporter: 'list',
    outputDir: join(tmpdir(), 'messora-content-results'),
    use: {
        ...devices['Desktop Chrome'],
        baseURL: process.env.E2E_BASE_URL ?? 'http://app.e2e.localhost:8590',
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        colorScheme: 'light',
        actionTimeout: 20_000,
        navigationTimeout: 45_000,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
});
