import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin, workspaceUrl } from './platform';
import { escapeRegExp } from './regexp';

/**
 * The platform admin panel on its own host (admin.<base>): a company is
 * opened, its panel is visited through read-only support access (with the
 * banner), and a suspension closes every address of it until it is
 * lifted. Runs after identity.spec.ts, which enrols the admin's second
 * factor.
 */

const RUN = Date.now().toString(36);
const COMPANY = { name: `Support Check ${RUN}`, slug: `sup-${RUN}` };

test.describe.configure({ mode: 'serial' });

test('the admin panel is only on the admin host', async ({ page }) => {
    // The internal route segment is never reachable directly.
    const res = await page.goto('/platform-admin/tenants');
    expect(res?.status()).toBe(404);
    // A workspace session does not open the admin panel either.
    await page.goto(PLATFORM.adminUrl + '/tenants');
    await expect(page).toHaveURL(/\/login\?next=%2Ftenants$/);
});

test('a company is opened, visited through support access, suspended and restored', async ({
    page,
    context,
}) => {
    await signInAdmin(page);

    await page.goto(PLATFORM.adminUrl + '/tenants');
    await expect(page.getByTestId('tenant-row').first()).toBeVisible();
    await page.getByRole('button', { name: 'New company' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Company name').fill(COMPANY.name);
    await dialog.getByLabel('Address').fill(COMPANY.slug);
    await dialog.getByRole('button', { name: 'Create' }).click();
    await dialog.getByRole('link', { name: COMPANY.name }).click();
    await expect(
        page
            .getByTestId('admin-detail-header')
            .getByRole('heading', { name: COMPANY.name }),
    ).toBeVisible();
    // A new company (trial, Growth) is used at the shared app host; its
    // own sub-domain is for Kurumsal (Enterprise) only.
    await page
        .getByTestId('admin-detail-header')
        .getByTestId('company-tab-settings')
        .click();
    await expect(page.getByTestId('hosting-mode')).toHaveText(
        'Shared address only',
    );
    await expect(page.getByTestId('links-url')).toHaveText(
        PLATFORM.platformUrl,
    );

    // Read-only support access opens the company's panel in a new tab, at
    // the shared host.
    await page.getByTestId('support-access').click();
    await page
        .getByLabel('Reason (shown to the company)')
        .fill('E2E support check');
    const [support] = await Promise.all([
        context.waitForEvent('page'),
        page.getByRole('button', { name: 'Open panel' }).click(),
    ]);
    await support.waitForURL(
        new RegExp(`^${escapeRegExp(PLATFORM.platformUrl)}/$`),
    );
    const banner = support.getByTestId('support-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Read-only');
    await expect(banner).toContainText('E2E support check');
    await support.close();

    await page.goto(PLATFORM.adminUrl + '/support-access');
    const row = page.getByTestId('support-row').filter({
        hasText: COMPANY.name,
    });
    await expect(row.getByText('Active')).toBeVisible();
    await row.getByText('E2E support check').click();
    const details = page.getByTestId('detail-dialog');
    await expect(details).toContainText(COMPANY.name);
    await page.keyboard.press('Escape');
    await expect(details).toBeHidden();
    await row.getByRole('button', { name: 'End now' }).click();
    await expect(row.getByText('Active')).toHaveCount(0);

    // Kurumsal: the platform turns its own sub-domain on.
    await page.goto(PLATFORM.adminUrl + '/tenants?q=' + COMPANY.slug);
    await page.getByRole('link', { name: COMPANY.name }).click();
    await page.getByTestId('company-tab-billing').click();
    await page.getByTestId('tenant-plan-select').click();
    await page.getByRole('option', { name: 'Enterprise', exact: true }).click();
    await page.getByTestId('tenant-plan-save').click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Save plan' })
        .click();
    await expect(page.getByText('Plan saved.')).toBeVisible();
    await page.getByTestId('company-tab-settings').click();
    await page.waitForURL(/tab=settings/);
    await page.reload();
    await expect(page.getByTestId('hosting-mode')).toHaveText(
        'Own addresses (Enterprise)',
    );
    await page.getByRole('button', { name: 'Turn on sub-domain' }).click();
    await expect(page.getByText('Sub-domain saved.')).toBeVisible();
    await expect(page.getByTestId('links-url')).toHaveText(
        workspaceUrl(COMPANY.slug),
    );

    // Suspension: every address of the company says so.
    await page.getByRole('button', { name: 'Suspend' }).click();
    await page.getByRole('dialog').getByLabel('Reason').fill('Unpaid invoice');
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Suspend' })
        .click();
    await expect(page.getByTestId('suspended-reason')).toContainText(
        'Unpaid invoice',
    );
    const visitor = await context.newPage();
    // The API caches host resolutions for 15 s on other replicas; this
    // one forgot them at once.
    await visitor.goto(workspaceUrl(COMPANY.slug) + '/login');
    await expect(
        // The company was opened in Turkish (the dialog's default).
        visitor.getByRole('heading', {
            name: /This workspace is suspended|Bu çalışma alanı askıya alındı/,
        }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Lift suspension' }).click();
    await expect(page.getByTestId('suspended-reason')).toHaveCount(0);
    await visitor.reload();
    await expect(
        visitor.getByRole('heading', {
            name: /^(?:Sign in to.*|.*paneline giriş)$/,
        }),
    ).toBeVisible();
    await visitor.close();

    // Every step is in the platform audit log.
    await page.goto(PLATFORM.adminUrl + '/audit');
    for (const action of [
        'tenant.create',
        'tenant.subdomain',
        'support.grant',
        'support.end',
        'tenant.suspend',
        'tenant.unsuspend',
    ]) {
        await expect(
            page
                .getByTestId('platform-audit-row')
                .filter({ hasText: action })
                .first(),
        ).toBeVisible();
    }
});

test("a company's own address is removed", async ({ page }) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/tenants?q=' + COMPANY.slug);
    await page.getByRole('link', { name: COMPANY.name }).click();
    await page.getByTestId('company-tab-settings').click();
    const row = page.getByTestId('domain-row');
    await expect(row).toHaveCount(1);
    await row.getByTestId('remove-address').click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Remove address' })
        .click();
    await expect(row).toHaveCount(0);
    // Its links go to the shared address again.
    await expect(page.getByTestId('links-url')).toHaveText(
        PLATFORM.platformUrl,
    );
});
