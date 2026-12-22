import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * Screenshots of every admin page, light and dark, desktop (1440) and
 * phone (390), for review: only with E2E_SCREENSHOTS=<directory>. Runs
 * last (alphabetically), after the other specs filled the stack.
 */

const DIR = process.env.E2E_SCREENSHOTS;
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';

test.skip(!DIR || !process.env.E2E_ADMIN_URL, 'E2E_SCREENSHOTS not set');
test.setTimeout(15 * 60_000);

function techProvider(flag: '-enable' | '-disable') {
    try {
        execFileSync(
            'docker',
            [
                'compose',
                '-p',
                PROJECT,
                'exec',
                '-T',
                'messora-api',
                '/usr/local/bin/messora',
                'tech-provider',
                'set',
                flag,
            ],
            { cwd: '../..', stdio: 'ignore' },
        );
    } catch {
        // Not configured on this stack: the page shows its "off" state.
    }
}

test('every admin page, light and dark, 1440 and 390', async ({ page }) => {
    techProvider('-enable');
    try {
        await signInAdmin(page);
        await page.goto(PLATFORM.adminUrl + '/tenants?sort=oldest');
        const tenantHref = await page
            .getByTestId('tenant-row')
            .first()
            .getByRole('link')
            .first()
            .getAttribute('href');
        await page.goto(PLATFORM.adminUrl + '/users');
        const userHref = await page
            .getByTestId('user-row')
            .first()
            .getByRole('link')
            .first()
            .getAttribute('href');
        await page.goto(PLATFORM.adminUrl + '/onboardings');
        const rows = page.getByTestId('onboarding-row');
        const onboardingHref =
            (await rows.count()) > 0
                ? await rows
                      .first()
                      .getByRole('link')
                      .first()
                      .getAttribute('href')
                : null;
        const pages: [string, string][] = [
            ['overview', '/'],
            ['tenants', '/tenants'],
            ['tenant-detail', tenantHref ?? '/tenants'],
            [
                'tenant-billing',
                tenantHref ? `${tenantHref}?tab=billing` : '/tenants',
            ],
            ['users', '/users'],
            ['user-detail', userHref ?? '/users'],
            ['plan-requests', '/plan-requests?status=all'],
            ['support-access', '/support-access'],
            ['onboardings', '/onboardings'],
            ['onboarding-detail', onboardingHref ?? '/onboardings'],
            ['google-analytics', '/google/analytics'],
            ['google-conversions', '/google/conversions'],
            ['google-search', '/google/search'],
            ['google-index', '/google/search?tab=index'],
            ['google-tags', '/google/tags'],
            ['billing', '/billing'],
            ['payments', '/payments?status=all'],
            ['subscriptions', '/subscriptions'],
            ['proformas', '/proformas'],
            ['invoices', '/invoices?status=all'],
            ['plans', '/plans'],
            ['plan-editor', '/plans/growth'],
            ['plan-new', '/plans/new'],
            ['meta-rates', '/meta-rates'],
            ['ai-prices', '/ai-prices'],
            ['failed-jobs', '/failed-jobs'],
            ['audit', '/audit'],
            ['settings-general', '/settings'],
            ['settings-flags', '/settings/flags'],
            ['settings-email', '/settings/email'],
            ['settings-tech-provider', '/settings/tech-provider'],
            ['settings-ai', '/settings/ai'],
            ['settings-billing', '/settings/billing'],
            ['settings-branding', '/settings/branding'],
            ['settings-legal', '/settings/legal'],
            ['settings-limits', '/settings/limits'],
            ['settings-media', '/settings/media'],
            ['settings-google', '/settings/google'],
        ];
        for (const scheme of ['light', 'dark'] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            await page.evaluate((s) => {
                try {
                    localStorage.setItem('theme', s);
                } catch {
                    // ignore
                }
            }, scheme);
            for (const width of [1440, 390]) {
                await page.setViewportSize({
                    width,
                    height: width > 500 ? 900 : 844,
                });
                const dir = join(DIR!, `${scheme}-${width}`);
                mkdirSync(dir, { recursive: true });
                for (const [name, path] of pages) {
                    await page.goto(PLATFORM.adminUrl + path);
                    await expect(page.locator('main')).toBeVisible();
                    await page.waitForLoadState('networkidle');
                    await page.screenshot({
                        path: join(dir, `${name}.png`),
                        fullPage: true,
                    });
                }
            }
        }
    } finally {
        techProvider('-disable');
    }
});
