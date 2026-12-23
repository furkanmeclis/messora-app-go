import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * Deleting a test company for good from the admin panel: only once it is
 * suspended, after a count of what goes and with its address typed. Needs
 * the worker, which counts and deletes.
 */

const COMPANY = { name: 'Purge Me E2E', slug: 'purge-me-e2e' };

test('a suspended company is counted, confirmed and deleted for good', async ({
    page,
}) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/tenants');
    await page.getByRole('button', { name: 'New company' }).click();
    const create = page.getByRole('dialog');
    await create.getByLabel('Company name').fill(COMPANY.name);
    await create.getByLabel('Address').fill(COMPANY.slug);
    await create.getByRole('button', { name: 'Create' }).click();
    await create.getByRole('link', { name: COMPANY.name }).click();
    await page.getByTestId('company-tab-settings').click();

    // An active company has no button, only what to do first.
    const section = page.getByTestId('company-purge');
    await expect(section).toContainText('Suspend the company first');
    await expect(page.getByTestId('purge-open')).toHaveCount(0);
    await page.getByRole('button', { name: 'Suspend' }).click();
    await page.getByRole('dialog').getByLabel('Reason').fill('E2E purge');
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Suspend' })
        .click();
    await expect(page.getByTestId('suspended-reason')).toBeVisible();

    await page.getByTestId('purge-open').click();
    const dialog = page.getByTestId('purge-dialog');
    await expect(dialog.getByTestId('purge-report')).toBeVisible({
        timeout: 30_000,
    });
    const execute = dialog.getByTestId('purge-execute');
    await expect(execute).toBeDisabled();
    const confirm = dialog.getByLabel(/^Type .+ to confirm$/);
    await confirm.fill('something-else');
    await expect(execute).toBeDisabled();
    await confirm.fill((await confirm.getAttribute('placeholder')) ?? '');
    await execute.click();

    await expect(page).toHaveURL(/\/tenants$/, { timeout: 30_000 });
    await expect(
        page.getByText(`${COMPANY.name} was deleted for good.`),
    ).toBeVisible();
    await page.goto(PLATFORM.adminUrl + '/tenants?q=' + COMPANY.slug);
    await expect(page.getByTestId('empty-state')).toBeVisible();
});
