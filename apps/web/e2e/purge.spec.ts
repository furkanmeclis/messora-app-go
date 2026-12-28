import { execFileSync } from 'node:child_process';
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

/** Runs SQL in the test stack: a trial that ended a month ago. */
function sql(query: string): string {
    return execFileSync(
        'docker',
        [
            'compose',
            '-p',
            process.env.E2E_PROJECT ?? 'messora-e2e',
            'exec',
            '-T',
            'postgres',
            'sh',
            '-c',
            'exec psql -qtA -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

test('an ended workspace is deleted once its date came and an admin approves', async ({
    page,
}) => {
    // One is due, the other has a week left.
    for (const [slug, code, left] of [
        ['ended-due-e2e', 'ZZ01', '-1 hour'],
        ['ended-waiting-e2e', 'ZZ02', '7 days'],
    ])
        sql(`
            WITH t AS (
                INSERT INTO tenants (slug, name, subscription_status, trial_ends_at, plan_key)
                VALUES ('${slug}', '${slug}', 'read_only', now() - interval '31 days', 'growth') RETURNING id
            ), s AS (
                INSERT INTO subscriptions (tenant_id, code, read_only_since, status_reason)
                SELECT id, '${code}', now() - interval '31 days', 'trial_ended' FROM t
                RETURNING tenant_id, read_only_since
            )
            INSERT INTO workspace_deletions (tenant_id, reason, ended_at, read_only_since, delete_after, warned_at)
            SELECT tenant_id, 'trial', read_only_since, read_only_since, now() + interval '${left}', now() - interval '14 days' FROM s;
        `);
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/workspace-deletions');
    const row = (slug: string) =>
        page.getByTestId('admin-workspace-deletion').filter({ hasText: slug });
    await expect(row('ended-waiting-e2e')).toContainText('Not due yet');
    await expect(
        row('ended-waiting-e2e').getByTestId('purge-open'),
    ).toHaveCount(0);
    const due = row('ended-due-e2e');
    await expect(due).toContainText('Needs approval');
    await due.getByTestId('purge-open').click();
    const dialog = page.getByTestId('purge-dialog');
    await expect(dialog).toContainText('This cannot be undone');
    await expect(dialog.getByTestId('purge-report')).toBeVisible({
        timeout: 30_000,
    });
    const execute = dialog.getByTestId('purge-execute');
    await expect(execute).toBeDisabled();
    const confirm = dialog.getByLabel(/^Type .+ to confirm$/);
    await confirm.fill((await confirm.getAttribute('placeholder')) ?? '');
    await execute.click();
    await expect(
        page.getByText('ended-due-e2e was deleted for good.'),
    ).toBeVisible({ timeout: 30_000 });
    await expect(due).toHaveCount(0);
    await expect(row('ended-waiting-e2e')).toBeVisible();
    expect(
        sql(`SELECT count(*) FROM tenants WHERE slug LIKE 'ended-%-e2e'`),
    ).toBe('1');
});
