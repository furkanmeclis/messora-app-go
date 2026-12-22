import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The platform admin's plan editor: a new plan is validated,
 * filled in over the tabs (limits with units and "unlimited", features from
 * the entitlement catalogue with the planned ones locked), previewed as on
 * the pricing page, saved, and its history shows the creation. Leaving with
 * unsaved changes asks first. The plan stays inactive and hidden, so no
 * other spec sees it. Needs identity.spec.ts (the admin's second factor).
 */

const KEY = `e2e-${Date.now().toString(36)}`;

test.skip(!process.env.E2E_ADMIN_URL, 'needs the admin host');

test('a plan is created, validated and previewed in the editor', async ({
    page,
}) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/plans');
    await page.getByTestId('plan-add').click();
    await expect(page.getByTestId('plan-editor')).toBeVisible();
    await expect(
        page.getByTestId('admin-detail-header').getByRole('heading'),
    ).toBeVisible();

    // Saving an empty plan names what is missing.
    await page.getByTestId('plan-save').click();
    await expect(page.getByTestId('plan-dirty')).toHaveText(
        'Fix the marked fields first.',
    );
    await expect(page.getByText('Required.').first()).toBeVisible();

    await page.getByLabel('Key', { exact: true }).fill(KEY);
    await page.getByLabel('Name (Turkish)').fill('E2E Deneme');
    await page.getByLabel('Name (English)').fill('E2E Trial');
    await page
        .getByLabel('Description (English)')
        .fill('A plan the end-to-end tests made.');
    // Not offered to anyone: inactive and hidden.
    await page.getByTestId('plan-active').click();
    await page.getByTestId('plan-public').click();

    await page.getByTestId('plan-tab-pricing').click();
    await page.getByLabel('Monthly price').fill('12.345');
    await page.getByTestId('plan-save').click();
    await expect(page.getByText('A price like 29 or 29.50.')).toBeVisible();
    await page.getByLabel('Monthly price').fill('99');
    await page.getByLabel('Yearly price').fill('2000');
    await expect(
        page.getByText(
            'The yearly price is more than twelve monthly payments.',
        ),
    ).toBeVisible();
    await page.getByLabel('Yearly price').fill('990');

    // Limits: grouped, with units; storage in GiB; unlimited switches.
    await page.getByTestId('plan-tab-limits').click();
    const users = page.getByTestId('limit-users');
    await users.getByRole('switch').click(); // unlimited → a number
    await page.getByLabel('Users', { exact: true }).fill('3');
    await expect(page.getByTestId('limit-storage_bytes')).toContainText('GiB');

    // Features come from the catalogue (no planned features are left).
    // Those that became Market extensions are not here: the plan matrix
    // decides them, once the plan is saved.
    await page.getByTestId('plan-tab-features').click();
    await page.getByTestId('plan-feature-custom_smtp').click();
    await expect(page.getByTestId('plan-feature-webhooks')).toHaveCount(0);

    // Contact tiers are edited in their own tab.
    await page.getByTestId('plan-tab-tiers').click();
    await expect(page.getByTestId('contact-tiers-editor')).toBeVisible();

    // The pricing page preview follows the draft, in either language.
    await page.getByTestId('plan-tab-preview').click();
    const preview = page.getByTestId('plan-preview');
    await expect(preview).toContainText('E2E Deneme');
    await expect(preview).toContainText('990');
    await expect(preview).toContainText('Not public');
    await page.getByRole('radio', { name: 'EN' }).click();
    await expect(preview).toContainText('E2E Trial');

    await page.getByTestId('plan-save').click();
    await expect(page.getByText('Plan added.')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/plans/${KEY}$`));
    await expect(page.getByTestId('plan-dirty')).toHaveText(
        'All changes saved',
    );

    // The matrix: a sub-extension sits under its main; it cannot be
    // included while its main is hidden.
    await page.getByTestId('plan-tab-extensions').click();
    const matrix = page.getByTestId('plan-extension-matrix');
    await expect(
        matrix.locator(
            '[data-testid="plan-extension-row"][data-extension-key="mcp-inbox"]',
        ),
    ).toHaveAttribute('data-depth', '1');
    await page.getByTestId('plan-extension-mcp-hidden').check();
    await expect(
        page.getByTestId('plan-extension-mcp-inbox-included'),
    ).toBeDisabled();
    await page.getByTestId('plan-extension-save').click();
    await expect(page.getByText('Plan extensions saved.')).toBeVisible();

    // History: the creation is in the plan's audit trail.
    await page.getByTestId('plan-tab-history').click();
    await expect(
        page
            .getByTestId('platform-audit-row')
            .filter({ hasText: 'plan.create' }),
    ).toHaveCount(1);

    // Unsaved changes: leaving through a link asks first.
    await page.getByTestId('plan-tab-general').click();
    await page.getByLabel('Name (English)').fill('E2E Trial (edited)');
    await page.getByRole('link', { name: 'Companies' }).first().click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('unsaved changes');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(new RegExp(`/plans/${KEY}$`));
    await page.getByTestId('plan-save').click();
    await expect(page.getByText('Plan saved.')).toBeVisible();

    // The card on the plans page.
    await page.goto(PLATFORM.adminUrl + '/plans');
    const card = page.locator(`[data-testid="plan-card"][data-plan="${KEY}"]`);
    await expect(card).toContainText('E2E Trial (edited)');
    await expect(card.getByTestId('plan-users')).toHaveText('3');
});
