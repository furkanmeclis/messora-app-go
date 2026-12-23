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
            // Today
            ['today', '/'],
            // Customers
            ['tenants', '/tenants'],
            ['tenant-detail', tenantHref ?? '/tenants'],
            [
                'tenant-billing',
                tenantHref ? `${tenantHref}?tab=billing` : '/tenants',
            ],
            ['users', '/users'],
            ['user-detail', userHref ?? '/users'],
            ['onboardings', '/onboardings'],
            ['onboarding-detail', onboardingHref ?? '/onboardings'],
            ['providers', '/providers'],
            ['providers-applications', '/providers/applications?status=all'],
            ['providers-report', '/providers/report'],
            // Support
            ['tickets', '/tickets'],
            ['feedback', '/feedback'],
            ['data-requests', '/data-requests'],
            ['account-deletions', '/account-deletions'],
            ['support-access', '/support-access'],
            // Revenue (billing carries the daily activity card)
            ['billing', '/billing'],
            ['subscriptions', '/subscriptions'],
            ['plan-requests', '/plan-requests?status=all'],
            ['payments', '/payments?status=all'],
            ['card-payments', '/card-payments'],
            ['paytr-callbacks', '/paytr/callbacks'],
            ['proformas', '/proformas'],
            ['invoices', '/invoices?status=all'],
            ['codes', '/codes'],
            ['referrals', '/referrals'],
            // Growth
            ['acquisition', '/acquisition'],
            ['google-conversions', '/google/conversions'],
            ['google-analytics', '/google/analytics'],
            ['google-search', '/google/search'],
            ['google-index', '/google/search?tab=index'],
            ['google-tags', '/google/tags'],
            ['assistant-usage', '/assistant-usage'],
            // Product
            ['plans', '/plans'],
            ['plan-editor', '/plans/growth'],
            ['plan-new', '/plans/new'],
            ['extensions', '/extensions'],
            ['meta-rates', '/meta-rates'],
            ['ai-prices', '/ai-prices'],
            ['mobile-versions', '/mobile/versions'],
            ['mobile-source-maps', '/mobile/source-maps'],
            // Health
            ['system', '/system'],
            ['errors', '/errors'],
            ['mobile-errors', '/mobile/errors'],
            ['failed-jobs', '/failed-jobs'],
            ['status-incidents', '/status-incidents'],
            ['audit', '/audit'],
            ['admin-mcp', '/admin-mcp'],
            ['mcp-connections', '/mcp-connections'],
            // Settings and account
            ['account', '/account'],
            ['settings-general', '/settings'],
            ['settings-flags', '/settings/flags'],
            ['settings-sign-in', '/settings/sign-in'],
            ['settings-admins', '/settings/admins'],
            ['settings-email', '/settings/email'],
            ['settings-web-push', '/settings/web-push'],
            ['settings-mobile-push', '/settings/mobile-push'],
            ['settings-tech-provider', '/settings/tech-provider'],
            ['settings-ai', '/settings/ai'],
            ['settings-billing', '/settings/billing'],
            ['settings-paytr', '/settings/paytr'],
            ['settings-exchange-rate', '/settings/exchange-rate'],
            ['settings-branding', '/settings/branding'],
            ['settings-legal', '/settings/legal'],
            ['settings-support', '/settings/support'],
            ['settings-limits', '/settings/limits'],
            ['settings-media', '/settings/media'],
            ['settings-google', '/settings/google'],
            ['settings-alerts', '/settings/alerts'],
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
