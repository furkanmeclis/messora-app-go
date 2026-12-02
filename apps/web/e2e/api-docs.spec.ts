import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The public API reference (apps/docs, Fumadocs): reachable without signing
 * in, rendered from /api/v1/openapi.json, and loading nothing from other
 * origins (no CDN, fonts or telemetry) under its CSP.
 */

/**
 * Opens the search from scope and types into its field. The button does
 * nothing before the page is hydrated, and keys typed before the dialog has
 * the focus are lost.
 */
async function search(page: Page, scope: Page | Locator, text: string) {
    const field = page.getByRole('dialog').getByRole('combobox');
    await expect(async () => {
        if (!(await field.isVisible()))
            await scope
                .getByRole('button', { name: /^Search/ })
                .first()
                .click({ timeout: 2_000 });
        await expect(field).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await field.fill(text);
}

test('the public OpenAPI document is anonymous and API-key only', async ({
    request,
}) => {
    const res = await request.get('/api/v1/openapi.json');
    expect(res.status()).toBe(200);
    const doc = await res.json();
    expect(doc.info.title).toBe('Messora API');
    expect(doc.paths['/messages'].post).toBeTruthy();
    for (const internal of [
        '/auth/login',
        '/auth/signup',
        '/platform/tenants',
        '/users',
        '/roles',
    ]) {
        expect(doc.paths[internal]).toBeUndefined();
    }
    expect(Object.keys(doc.components.securitySchemes)).toEqual(['apiKey']);
});

test('only the API reference home page is indexed', async ({
    page,
    request,
    baseURL,
}) => {
    const origin = new URL(baseURL!).origin;
    const robots = page.locator('meta[name="robots"]');

    const home = await page.goto('/docs/api');
    expect(home?.headers()['x-robots-tag']).toBeUndefined();
    await expect(robots).toHaveAttribute('content', /^index, follow$/);
    await expect(page).toHaveTitle('Messora API reference');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `${origin}/docs/api`,
    );
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute(
        'content',
        'en_US',
    );
    const image = await page
        .locator('meta[property="og:image"]')
        .first()
        .getAttribute('content');
    expect(image).toBe(`${origin}/docs/og.png`);
    expect((await request.get(image!)).status()).toBe(200);

    const op = await page.goto('/docs/api/messaging/messages/send-message');
    expect(op?.headers()['x-robots-tag']).toBe('noindex, follow');
    await expect(robots).toHaveAttribute('content', /noindex/);

    // robots.txt lets crawlers read both (the panel stays disallowed).
    const txt = await (await request.get('/robots.txt')).text();
    expect(txt).toContain('Allow: /docs/api');
    expect(txt).toContain('Allow: /docs/partner');
    expect(txt).toContain('Disallow: /');
});

test('the API reference renders, searches and shows code samples', async ({
    page,
    baseURL,
}) => {
    const origin = new URL(baseURL!).origin;
    const foreign: string[] = [];
    const problems: string[] = [];
    page.on('request', (r) => {
        const u = new URL(r.url());
        if (u.protocol.startsWith('http') && u.origin !== origin)
            foreign.push(r.url());
    });
    page.on('console', (m) => {
        if (m.type() === 'error' && /Content Security Policy/i.test(m.text()))
            problems.push(m.text());
    });
    page.on('pageerror', (e) => problems.push(e.message));

    // No session cookie: the page must not redirect to the sign-in page.
    await page.goto('/docs/api');
    await expect(page).toHaveURL(/\/docs\/api$/);
    await expect(
        page.getByRole('heading', { name: 'Messora API' }).first(),
    ).toBeVisible();
    // The introduction is the API's own (info.description).
    await expect(
        page.getByRole('heading', { name: 'Your API address' }),
    ).toBeVisible();
    await expect(
        page.getByRole('heading', { name: 'Authentication' }),
    ).toBeVisible();
    // The navigation follows the document's tag groups and display names.
    const nav = page.getByRole('complementary');
    await expect(nav.getByText('Messaging', { exact: true })).toBeVisible();
    await expect(nav.getByText('API keys', { exact: true })).toBeVisible();
    // The plan catalogue and the Partner API are not part of the reference.
    await expect(nav.getByText('Plans', { exact: true })).toHaveCount(0);
    await expect(nav.getByText('Sub-customers', { exact: true })).toHaveCount(
        0,
    );

    // The sidebar's system health reads the public status on this origin.
    await nav.getByRole('button', { name: 'System health' }).click();
    await expect(page.getByText('API', { exact: true }).last()).toBeVisible();
    await page.keyboard.press('Escape');

    // Search finds the messages operations.
    await search(page, nav, 'Queue a WhatsApp message');
    const hit = page
        .getByRole('option')
        .filter({ hasText: 'Queue a WhatsApp message' });
    await expect(hit.first()).toBeVisible();
    await hit.first().click();

    // The operation shows a curl sample with the bearer key.
    await expect(page).toHaveURL(
        /\/docs\/api\/messaging\/messages\/send-message/,
    );
    await expect(
        page.getByRole('heading', { name: 'Queue a WhatsApp message' }).first(),
    ).toBeVisible();
    const sample = page
        .locator('pre')
        .filter({ hasText: 'curl -X POST' })
        .filter({ hasText: '/api/v1/messages' });
    await expect(sample.first()).toBeVisible();
    await expect(sample.first()).toContainText(
        'Authorization: Bearer msk_live_YOUR_KEY',
    );

    expect(foreign, 'requests to other origins').toEqual([]);
    expect(problems, 'CSP violations or page errors').toEqual([]);
});

test('the Partner API has its own reference, document and search', async ({
    page,
    request,
    baseURL,
}) => {
    const origin = new URL(baseURL!).origin;
    const res = await request.get('/api/v1/partner/openapi.json');
    expect(res.status()).toBe(200);
    const doc = await res.json();
    expect(doc.info.title).toBe('Messora Partner API');
    expect(doc.paths['/partner/messages'].post).toBeTruthy();
    expect(doc.paths['/messages']).toBeUndefined();
    const main = await (await request.get('/api/v1/openapi.json')).json();
    expect(main.paths['/partner/messages']).toBeUndefined();

    const home = await page.goto('/docs/partner');
    expect(home?.headers()['x-robots-tag']).toBeUndefined();
    await expect(page).toHaveTitle('Messora Partner API reference');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `${origin}/docs/partner`,
    );
    const nav = page.getByRole('complementary');
    await expect(nav.getByText('Guides', { exact: true })).toBeVisible();
    await expect(
        nav.getByText('Customers & credits', { exact: true }),
    ).toBeVisible();
    await expect(nav.getByText('Messaging', { exact: true })).toHaveCount(0);

    // Search stays inside the Partner API.
    await search(page, nav, 'Send a template');
    const hit = page.getByRole('option').filter({ hasText: 'Send a template' });
    await expect(hit.first()).toBeVisible();
    await hit.first().click();
    await expect(page).toHaveURL(
        /\/docs\/partner\/sending\/messages\/send-message/,
    );
    const sample = page
        .locator('pre')
        .filter({ hasText: 'curl -X POST' })
        .filter({ hasText: '/api/v1/partner/messages' });
    await expect(sample.first()).toBeVisible();

    // The old addresses inside the main reference lead here.
    await page.goto('/docs/api/partner-api/credits');
    await expect(page).toHaveURL(/\/docs\/partner\/guides\/credits$/);
    await page.goto('/docs/api/partner-api/partner/send-partner-message');
    await expect(page).toHaveURL(
        /\/docs\/partner\/sending\/messages\/send-message$/,
    );
});
