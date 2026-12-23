import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';
import { escapeRegExp } from './regexp';

/**
 * The admin panel's shell, lists and runtime settings: the
 * Messora logo, the seven sections with their tabs, breadcrumbs, the user
 * menu and keyboard shortcuts from the navigation config, old addresses
 * redirecting with their query, a data table with quick filters, sorting and CSV export, the
 * Platform settings sub-navigation (old addresses redirect), and a legal
 * link set here reaching the sign-in screens, and the one list shell
 * (header, filter bar, table) at desktop and phone width. Needs
 * identity.spec.ts.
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
    await page.getByTestId('admin-home-heading').click();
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
    await page.getByTestId('admin-user-menu').click();
    await page.getByTestId('admin-language').click();
    await page.getByRole('menuitemradio', { name: 'Türkçe' }).click();
    await expect(page.getByRole('heading', { name: 'Firmalar' })).toBeVisible();
    await page.getByTestId('admin-user-menu').click();
    await page.getByTestId('admin-language').click();
    await page.getByRole('menuitemradio', { name: 'English' }).click();
    await expect(
        page.getByRole('heading', { name: 'Companies' }),
    ).toBeVisible();
});

test('seven sections, tabs, breadcrumbs, old addresses and the user menu', async ({
    page,
}) => {
    await signInAdmin(page);
    await expect(page.getByTestId('admin-nav-section')).toHaveText([
        'Today',
        'Customers',
        'Support',
        'Revenue',
        'Growth',
        'Product',
        'Health',
    ]);

    // Collections: one sidebar item, three tabs (one outside its address).
    await page
        .getByRole('link', { name: 'Collections', exact: true })
        .first()
        .click();
    await expect(page).toHaveURL(/\/payments$/);
    const tabs = page.getByRole('navigation', { name: 'Collections' });
    await tabs.getByRole('link', { name: 'Card', exact: true }).click();
    await expect(page).toHaveURL(/\/card-payments$/);
    await expect(page.getByTestId('admin-breadcrumbs')).toContainText(
        /Revenue.*Collections.*Card/,
    );
    await tabs.getByRole('link', { name: 'PayTR records' }).click();
    await expect(page).toHaveURL(/\/paytr\/callbacks$/);
    await expect(
        tabs.getByRole('link', { name: 'PayTR records' }),
    ).toHaveAttribute('aria-current', 'page');
    await tabs.getByRole('link', { name: 'Bank transfer' }).click();
    await expect(page).toHaveURL(/\/payments$/);

    // Old addresses redirect for good, the query kept.
    for (const [from, to] of [
        ['/billing-settings', '/settings/billing'],
        ['/email', '/settings/notifications'],
        ['/alerts', '/settings/alerts'],
        ['/paytr', '/settings/paytr'],
        ['/tech-provider', '/settings/tech-provider'],
        ['/sign-in', '/settings/sign-in'],
        ['/ai-keys', '/settings/ai'],
        ['/support', '/support-access'],
        ['/exchange-rate', '/settings/exchange-rate'],
        ['/settings/email', '/settings/notifications'],
        ['/settings/web-push', '/settings/notifications'],
        ['/settings/mobile-push', '/settings/notifications'],
        ['/settings/legal', '/settings/branding'],
    ]) {
        await page.goto(PLATFORM.adminUrl + from + '?x=1');
        await expect(page).toHaveURL(
            new RegExp(`${escapeRegExp(to + '?x=1')}$`),
        );
    }

    // My account lives in the user menu.
    await page.getByTestId('admin-user-menu').click();
    await page.getByRole('menuitem', { name: 'My account' }).click();
    await expect(page).toHaveURL(/\/account$/);
});

test('adding a platform admin: who and why, then the code', async ({
    page,
}) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/settings/admins');
    await page.getByTestId('platform-admin-add').click();
    const dialog = page.getByTestId('admin-add');
    // An unknown address is refused before a code is asked for.
    await dialog.getByLabel('E-mail').fill('nobody-here@example.com');
    await expect(page.getByTestId('admin-add-next')).toBeDisabled();
    await dialog.getByLabel('Reason').fill('Joined the support team');
    await page.getByTestId('admin-add-next').click();
    await expect(page.getByTestId('admin-add-error')).toContainText(
        'No account uses this address',
    );
    await expect(page.getByTestId('admin-add-step')).toHaveText('Step 1 of 2');
    // An account: the code is the last step, a wrong one changes nothing.
    await dialog.getByLabel('E-mail').fill('ari@example.com');
    await page.getByTestId('admin-add-next').click();
    await expect(page.getByTestId('admin-add-step')).toHaveText('Step 2 of 2');
    await dialog.getByLabel('Code from your authenticator app').fill('000000');
    await page.getByTestId('admin-add-confirm').click();
    await expect(page.getByTestId('admin-add-error')).toContainText(
        'Nothing was changed',
    );
    await page.keyboard.press('Escape');
    await expect(
        page.getByTestId('platform-admins').getByText('ari@example.com'),
    ).toHaveCount(0);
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

test('one list shell: header, filters, table; clear filters; phone width', async ({
    page,
}) => {
    await signInAdmin(page);
    // A server-paged list and a client list share the same order.
    for (const path of ['/tenants', '/payments']) {
        await page.goto(PLATFORM.adminUrl + path);
        const order = await page.evaluate(() =>
            ['admin-list-header', 'admin-filter-bar', 'admin-table'].map(
                (id) => {
                    const el = document.querySelector(`[data-testid="${id}"]`);
                    if (!el) return -1;
                    return [
                        ...document.querySelectorAll('[data-testid]'),
                    ].indexOf(el);
                },
            ),
        );
        expect(order.every((i) => i >= 0)).toBe(true);
        expect(order).toEqual([...order].sort((a, b) => a - b));
    }

    // "Clear filters" drops every filter from the address.
    await page.goto(
        PLATFORM.adminUrl + '/tenants?q=zz-none&status=suspended&plan=none',
    );
    const bar = page.getByTestId('admin-filter-bar');
    await bar.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL(/\/tenants$/);
    await page.goto(PLATFORM.adminUrl + '/payments?status=matched&q=zz-none');
    await bar.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL(/\/payments$/);

    // A phone: nothing wider than the screen, the table scrolls in its box.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PLATFORM.adminUrl + '/tenants');
    await expect(page.getByTestId('tenant-row').first()).toBeVisible();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    const box = await page
        .getByTestId('admin-table')
        .evaluate((root) =>
            [root, ...root.querySelectorAll('div')].some((el) =>
                ['auto', 'scroll'].includes(getComputedStyle(el).overflowX),
            ),
        );
    expect(box).toBe(true);
});

test('platform settings: sub-navigation, redirects and a legal link', async ({
    page,
    browser,
}) => {
    await signInAdmin(page);
    // The old address of the e-mail sender leads to the page that has it now.
    await page.goto(PLATFORM.adminUrl + '/email');
    await expect(page).toHaveURL(/\/settings\/notifications$/);
    // E-mail, web push and mobile push are on one page.
    for (const id of ['email', 'web-push', 'mobile-push'])
        await expect(page.getByTestId(id)).toBeVisible();
    const nav = page.getByTestId('settings-nav');
    for (const name of [
        'Sign-up and addresses',
        'Feature flags',
        'Notifications and e-mail',
        'Meta Tech Provider',
        'Brand and legal',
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
    await nav.getByRole('link', { name: 'Brand and legal' }).click();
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
