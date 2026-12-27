import { expect, test, type Page } from '@playwright/test';

/**
 * The public status page (`messora status-page`) at status.<E2E_BASE_DOMAIN>
 * through the edge, rendering the API's public status documents
 * (GET /api/v1/status and /api/v1/status/history). Only coarse states may
 * reach it: no internal host names, versions or queue names.
 */

const BASE = process.env.E2E_BASE_DOMAIN ?? 'e2e.localhost';
const PORT = new URL(process.env.E2E_BASE_URL ?? 'http://localhost:8090').port;
const STATUS = `http://status.${BASE}:${PORT}`;
const SCREENS = process.env.P12_SCREENS ?? 'test-results/p12-status';

const INTERNAL = [
    'messora-api',
    'postgres',
    'redis',
    'centrifugo',
    'asynq',
    'messora-worker',
    'messora-status',
];

async function shoot(page: Page, name: string) {
    for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(200);
        await page.screenshot({
            path: `${SCREENS}/${name}-${scheme}.png`,
            fullPage: true,
        });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

/** The status app polls the API; wait until it shows a loaded snapshot. */
async function openLoaded(page: Page, path: string) {
    await expect(async () => {
        await page.goto(STATUS + path);
        await expect(page.getByTestId('component')).toHaveCount(6, {
            timeout: 1_000,
        });
    }).toPass({ timeout: 60_000, intervals: [1_000, 2_000, 5_000] });
}

test('the status page shows every component with 90 days of uptime', async ({
    page,
}) => {
    await openLoaded(page, '/');
    const overall = page.getByTestId('overall');
    await expect(overall).toBeVisible();
    await expect(overall).toHaveAttribute(
        'data-status',
        /^(operational|degraded|partial_outage|major_outage|maintenance)$/,
    );
    for (const key of [
        'app',
        'api',
        'webhooks',
        'realtime',
        'email',
        'website',
    ]) {
        const row = page.locator(
            `[data-testid="component"][data-key="${key}"]`,
        );
        await expect(row).toHaveCount(1);
        await expect(row.locator('.bar')).toHaveCount(90);
    }
    await expect(
        page.getByRole('heading', { name: 'Geçmiş olaylar' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');

    const html = await page.content();
    for (const word of INTERNAL) expect(html).not.toContain(word);
    await shoot(page, 'status-tr');

    await openLoaded(page, '/en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(
        page.getByRole('heading', { name: 'Past incidents' }),
    ).toBeVisible();
    // The languages are plain links in a menu that opens without JavaScript.
    await page.getByTestId('languages').locator('summary').click();
    await expect(page.getByRole('link', { name: 'Türkçe' })).toBeVisible();
    await page.getByRole('link', { name: 'Deutsch' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await openLoaded(page, '/en');
    await shoot(page, 'status-en');
});

test('the status page speaks six languages and tells search engines so', async ({
    page,
}) => {
    for (const lang of ['tr', 'en', 'de', 'fr', 'it', 'es']) {
        const path = lang === 'tr' ? '/' : `/${lang}`;
        await openLoaded(page, path);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
            'href',
            new RegExp(`^https?://[^/]+${path}$`),
        );
        // Six languages and x-default.
        await expect(page.locator('link[hreflang]')).toHaveCount(7);
        const feed = path === '/' ? '/feed.atom' : `${path}/feed.atom`;
        expect((await page.goto(STATUS + feed))?.status()).toBe(200);
    }
    const robots = await page.goto(STATUS + '/robots.txt');
    expect(await robots?.text()).toContain('/sitemap.xml');
    const sitemap = await page.goto(STATUS + '/sitemap.xml');
    expect(((await sitemap?.text()) ?? '').match(/<loc>/g)).toHaveLength(6);
});

// Through the browser: Chromium resolves *.localhost to the loopback
// address, Node's request context may not (see tenant-hosts.spec.ts).
test('the status host serves the Atom feed, health and strict headers', async ({
    page,
}) => {
    const res = await page.goto(STATUS + '/feed.atom');
    expect(res?.status()).toBe(200);
    expect(res?.headers()['content-type']).toContain('application/atom+xml');
    const feed = (await res?.text()) ?? '';
    expect(feed).toContain('<feed xmlns="http://www.w3.org/2005/Atom"');
    for (const word of INTERNAL) expect(feed).not.toContain(word);

    const home = await page.goto(STATUS + '/');
    expect(home?.status()).toBe(200);
    expect(home?.headers()['content-security-policy']).toContain(
        "default-src 'none'",
    );
    expect(home?.headers()['x-content-type-options']).toBe('nosniff');

    expect((await page.goto(STATUS + '/healthz'))?.status()).toBe(200);
    // The status host is the status app only: the API and the panel are
    // not reachable through it.
    expect((await page.goto(STATUS + '/api/v1/plans'))?.status()).toBe(404);
    expect((await page.goto(STATUS + '/login'))?.status()).toBe(404);
});
