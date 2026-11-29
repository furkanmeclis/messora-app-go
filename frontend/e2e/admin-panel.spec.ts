import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The admin panel's shell, lists and runtime settings (Phase 18 P2): the
 * Messora logo, breadcrumbs and keyboard shortcuts from the navigation
 * config, a data table with quick filters, sorting and CSV export, the
 * Platform settings sub-navigation (old addresses redirect), and a legal
 * link set here reaching the sign-in screens. Needs identity.spec.ts.
 */

test.skip(!process.env.E2E_ADMIN_URL, 'needs the admin host');
test.describe.configure({ mode: 'serial' });

test('the shell: logo, breadcrumbs, shortcuts and language', async ({
    page,
}) => {
    await signInAdmin(page);
    await expect(page.getByTestId('admin-logo')).toContainText('messora');
    await expect(page.getByTestId('admin-logo')).toContainText(
        'Platform admin',
    );

    // G then T opens Companies; the breadcrumbs follow.
    await page.getByRole('heading', { name: 'Overview', level: 1 }).click();
    await page.keyboard.press('g');
    await page.keyboard.press('t');
    await expect(page).toHaveURL(/\/tenants$/);
    await expect(page.getByTestId('admin-breadcrumbs')).toContainText(
        'Companies',
    );
    await page.keyboard.press('?');
    await expect(page.getByTestId('admin-shortcuts')).toContainText(
        'Failed jobs',
    );
    await page.keyboard.press('Escape');

    // Turkish and back.
    await page.getByTestId('admin-language').click();
    await page.getByRole('menuitemradio', { name: 'Türkçe' }).click();
    await expect(page.getByRole('heading', { name: 'Firmalar' })).toBeVisible();
    await page.getByTestId('admin-language').click();
    await page.getByRole('menuitemradio', { name: 'English' }).click();
    await expect(
        page.getByRole('heading', { name: 'Companies' }),
    ).toBeVisible();
});

test('a list: quick filters, sorting, paging and CSV', async ({ page }) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/tenants');
    await expect(page.getByTestId('tenant-row').first()).toBeVisible();
    // Sorting by name is a server sort with numbered pages.
    await page.getByRole('button', { name: /^Company/ }).click();
    await expect(page).toHaveURL(/sort=name_asc/);
    await expect(page.getByTestId('table-rows')).toContainText(/of \d+/);
    // A status chip filters on the server.
    await page.getByTestId('chip-status-suspended').click();
    await expect(page).toHaveURL(/status=suspended/);
    await page.getByTestId('chip-status-all').click();
    await expect(page).not.toHaveURL(/status=/);
    // CSV of the page.
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTestId('csv-export').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(
        /^companies-\d{4}-\d{2}-\d{2}\.csv$/,
    );

    // A row opens its detail drawer (audit log).
    await page.goto(PLATFORM.adminUrl + '/audit');
    await page.getByTestId('platform-audit-row').first().click();
    await expect(page.getByTestId('detail-sheet')).toBeVisible();
});

test('platform settings: sub-navigation, redirects and a legal link', async ({
    page,
    browser,
}) => {
    await signInAdmin(page);
    // The old address of the e-mail sender redirects into settings.
    await page.goto(PLATFORM.adminUrl + '/email');
    await expect(page).toHaveURL(/\/settings\/email$/);
    const nav = page.getByTestId('settings-nav');
    for (const name of [
        'Sign-up and addresses',
        'Feature flags',
        'E-mail sender',
        'Meta Tech Provider',
        'Brand and support',
        'Legal pages',
        'Fair use',
        'Files and media',
    ]) {
        await expect(nav.getByRole('link', { name })).toBeVisible();
    }

    // Feature flags: switched on and off again (audited).
    await nav.getByRole('link', { name: 'Feature flags' }).click();
    await page.getByTestId('flag-passkeys').click();
    await page.getByTestId('runtime-flags-save').click();
    await expect(page.getByText('Settings saved.')).toBeVisible();
    await page.getByTestId('flag-passkeys').click();
    await page.getByTestId('runtime-flags-save').click();
    await expect(page.getByTestId('flag-passkeys')).not.toBeChecked();

    // Legal pages: a new privacy address reaches the sign-in screen. Earlier
    // "Settings saved." notices may still be on screen, so the save is
    // proven by the sign-in page itself (reloaded until it shows the link).
    const saved = page.getByText('Settings saved.');
    await nav.getByRole('link', { name: 'Legal pages' }).click();
    const privacy = page.getByLabel('Privacy policy');
    const before = await privacy.inputValue();
    await privacy.fill('https://messora.tech/legal/privacy-policy?e2e=1');
    await page.getByTestId('runtime-legal-save').click();
    await expect(saved.last()).toBeVisible();
    const visitor = await browser.newPage();
    await expect(async () => {
        await visitor.goto(PLATFORM.platformUrl + '/login');
        await expect(
            visitor.getByRole('link', { name: /^(Privacy|Gizlilik)/ }).last(),
        ).toHaveAttribute('href', /e2e=1/, { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await visitor.close();
    await privacy.fill(before);
    await page.getByTestId('runtime-legal-save').click();
    await expect(saved.last()).toBeVisible();

    // Every change is in the platform audit log.
    await page.goto(PLATFORM.adminUrl + '/audit?action=platform.');
    await expect(
        page
            .getByTestId('platform-audit-row')
            .filter({ hasText: 'platform.settings_update' })
            .first(),
    ).toBeVisible();
});
