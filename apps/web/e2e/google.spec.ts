import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The Google section of the platform admin panel against the fake Google of
 * `messora fake-meta`: not connected, connecting, reports, a sitemap, a
 * pixel and its publication. The index status needs a website with a
 * sitemap and is covered by the Go integration tests.
 */

const FAKE = process.env.E2E_PAYTR_URL ?? 'http://localhost:8099';

test.describe.configure({ mode: 'serial' });

test('the Google section, from connecting to publishing', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await signInAdmin(page);

    // Not connected: every page leads to the settings.
    for (const path of ['analytics', 'search', 'tags']) {
        await page.goto(`${PLATFORM.adminUrl}/google/${path}`);
        await expect(page.getByTestId('google-not-connected')).toBeVisible();
    }
    // The last one, Tag Manager, also says what to do in Google.
    await expect(page.getByTestId('gtm-connect-steps')).toContainText(
        'Tag Manager API',
    );
    await page.getByRole('link', { name: 'Connect Google' }).click();
    await expect(page).toHaveURL(/\/settings\/google$/);

    // The key is write-only: saved, shown as an address, never again.
    const key = await (
        await page.request.get(`${FAKE}/google-fake/service-account`)
    ).text();
    const account = page.getByTestId('google-account');
    await page.getByTestId('google-key').fill('{"type":"authorized_user"}');
    await expect(page.getByTestId('google-key-save')).toBeDisabled();
    await page.getByTestId('google-key').fill(key);
    await page.getByTestId('google-key-save').click();
    await expect(account.getByRole('textbox').first()).toHaveValue(
        'panel@fake-project.iam.gserviceaccount.com',
    );
    await expect(page.getByTestId('google-key')).toHaveValue('');
    expect(await page.content()).not.toContain('PRIVATE KEY');

    const save = async (service: string, values: Record<string, string>) => {
        const card = page.getByTestId(`google-${service}`);
        for (const [label, value] of Object.entries(values))
            await card.getByLabel(label).fill(value);
        await card.getByRole('button', { name: 'Save' }).click();
        await page.getByTestId(`test-${service}`).click();
        return page.getByTestId(`result-${service}`);
    };
    await expect(
        await save('analytics', { 'GA4 property id': '999' }),
    ).toHaveAttribute('data-ok', 'false');
    await expect(
        await save('analytics', {
            'GA4 property id': '123456',
            'Measurement id': 'G-ABC1234567',
        }),
    ).toContainText('Example website');
    await expect(
        await save('search_console', { Property: 'sc-domain:example.com' }),
    ).toHaveAttribute('data-ok', 'true');
    await expect(
        await save('tag_manager', { 'Account id': '11', 'Container id': '22' }),
    ).toContainText('GTM-FAKE123');

    // Analytics. The worker may have stored the figures by now, and then
    // they are summed per day: either way a number.
    await page.goto(`${PLATFORM.adminUrl}/google/analytics`);
    await expect(
        page.getByTestId('metric-visitors').getByTestId('value'),
    ).toHaveText(/^[\d.,]+$/);
    await expect(
        page.getByTestId('google-live').getByTestId('value'),
    ).toHaveText('6');
    await page.getByTestId('by-campaigns').click();
    await expect(page.getByTestId('google-campaigns')).toContainText(
        'spring-whatsapp-api',
    );
    await page.getByTestId('metric-sessions').click();
    await expect(page.getByText('Sessions per day')).toBeVisible();
    await page.getByRole('button', { name: '7 days' }).click();
    await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}&to=/);

    // Search Console.
    await page.goto(`${PLATFORM.adminUrl}/google/search`);
    await expect(
        page.getByTestId('metric-clicks').getByTestId('value'),
    ).toHaveText(/^[\d.,]+$/);
    await expect(page.getByTestId('google-queries')).toContainText('messora');

    // A query's history reads the stored days (empty before the first sync).
    await page
        .getByTestId('google-queries')
        .getByRole('link', { name: 'messora', exact: true })
        .first()
        .click();
    await expect(page).toHaveURL(/\/google\/search\/query\?q=messora/);
    await expect(page.getByTestId('google-synced')).toBeVisible();
    await page.goBack();
    await page.getByRole('link', { name: 'Index status' }).click();
    await expect(page.getByTestId('sitemap-url')).toHaveValue(
        'https://example.com/sitemap.xml',
    );
    await page.getByTestId('sitemap-submit').click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Submit' })
        .click();
    await expect(page.getByTestId('google-sitemap')).toContainText(
        'https://example.com/sitemap.xml',
    );
    await expect(page.getByTestId('google-index')).toBeVisible();

    // A pixel goes to the draft, publishing needs the container's id.
    await page.goto(`${PLATFORM.adminUrl}/google/tags`);
    await expect(page.getByTestId('gtm-live')).toContainText('Version 1');
    await page.getByTestId('gtm-add').click();
    await page.getByTestId('pixel-submit').click();
    await expect(page.getByText('This is needed.').first()).toBeVisible();
    await page.getByLabel('Conversion id').fill('AW-123456789');
    await page.getByLabel('Conversion label').fill('abcDEF_123');
    await page.getByTestId('pixel-submit').click();
    await expect(page.getByTestId('gtm-change')).toHaveCount(2);
    await expect(page.getByTestId('gtm-tags')).toContainText(
        'Event - generate_lead',
    );
    await expect(page.getByTestId('gtm-step-published')).toHaveAttribute(
        'data-state',
        'todo',
    );
    await page.getByTestId('gtm-publish').click();
    await expect(page.getByTestId('publish-submit')).toBeDisabled();
    await page.getByTestId('publish-confirm').fill('GTM-FAKE123');
    await page.getByTestId('publish-submit').click();
    await expect(page.getByTestId('gtm-live')).toContainText('Version 2');
    await expect(page.getByTestId('gtm-change')).toHaveCount(0);

    // Conversions are Messora's own figures; the event for Analytics needs
    // the API secret, which is as write-only as the key.
    await page.goto(`${PLATFORM.adminUrl}/google/conversions`);
    const event = page.getByTestId('google-signup-event');
    await expect(page.getByTestId('google-conversions')).toBeVisible();
    await expect(event).toContainText('Not sent');
    await event.getByRole('link', { name: 'Connection settings' }).click();
    const secret = page.getByTestId('google-api-secret');
    await secret.getByLabel('API secret').fill('example-api-secret');
    await secret.getByRole('button', { name: 'Save' }).click();
    await expect(secret.getByText('Saved here')).toBeVisible();
    await expect(secret.getByLabel('Replace the API secret')).toHaveValue('');
    expect(await page.content()).not.toContain('example-api-secret');
    await page.goto(`${PLATFORM.adminUrl}/google/conversions`);
    await expect(event).toContainText('were sent to Analytics');
    await page.getByRole('radio', { name: 'First visit' }).click();
    await expect(page).toHaveURL(/touch=first&from=/);
    await page.getByRole('button', { name: '7 days' }).click();
    await expect(page).toHaveURL(/touch=first&from=/);

    // Every write is in the audit log.
    await page.goto(`${PLATFORM.adminUrl}/audit`);
    await expect(
        page.getByText('platform.google_tags_publish').first(),
    ).toBeVisible();
    expect(errors).toEqual([]);
});
