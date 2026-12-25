import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The provider panel (docs/PARTNERS.md "Panel"): a provider workspace's
 * owner finds "My customers" in the sidebar, creates a customer, grants it
 * credits with an expiry, changes its limits, suspends and reactivates it,
 * and sees it in the usage report and its CSV; a workspace without the
 * partner feature has no such section. The platform admin's provider
 * report lists the provider and opens its own report. Needs
 * identity.spec.ts first (the users reuse ari's password hash, the admin's
 * second factor).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const PASSWORD = 'Another-strong-pass-73';
const PLAN = 'provider-e2e';
const RUN = Date.now();
const SLUG = `prov-${RUN}`;
const COMPANY = `Haberci E2E ${RUN}`;
const OWNER = { email: `prov-owner-${RUN}@example.com`, name: 'Pia Provider' };
const CUSTOMER = {
    externalId: `acc-${RUN}`,
    name: 'Yıldız Mali Müşavirlik',
    display: 'Yıldız Muhasebe',
};

function sql(query: string): string {
    return execFileSync(
        'docker',
        [
            'compose',
            '-p',
            PROJECT,
            'exec',
            '-T',
            'postgres',
            'sh',
            '-c',
            'psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

/** Signs in at the shared app host (the user's only workspace opens). */
async function signIn(page: Page, email: string) {
    await page.goto(PLATFORM.platformUrl + '/login');
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    // A provider workspace (a plan with the Partner API) and its owner.
    sql(`
        INSERT INTO plans (key, name_tr, name_en, sort_order, limits, features, active, public)
        VALUES ('${PLAN}', 'Sağlayıcı E2E', 'Provider E2E', 90, '{}',
                '{"partner": true, "public_api": true, "webhooks": true}', true, false)
        ON CONFLICT (key) DO UPDATE SET active = true,
            features = plans.features || '{"partner": true, "public_api": true}'::jsonb;
        -- The plan matrix decides the features that became Market
        -- extensions: the provider plan includes the public API and
        -- webhooks.
        INSERT INTO extension_plan_rules (plan_key, extension_key, state)
        VALUES ('${PLAN}', 'public-api', 'included'), ('${PLAN}', 'webhooks', 'included')
        ON CONFLICT (plan_key, extension_key) DO UPDATE SET state = 'included';
        INSERT INTO tenants (slug, name, subscription_status, plan_key)
        VALUES ('${SLUG}', '${COMPANY}', 'active', '${PLAN}');
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${OWNER.email}', '${OWNER.name}', password_hash, now() FROM users WHERE email = 'ari@example.com';
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = '${SLUG}' AND u.email = '${OWNER.email}' AND r.key = 'owner';`);
});

test('a provider manages a customer and its credits', async ({ page }) => {
    test.skip(!PLATFORM.platformUrl, 'needs the shared app host');
    await signIn(page, OWNER.email);
    // An owner's first sign-in opens the setup; on to the panel.
    await page.goto(PLATFORM.platformUrl + '/');

    // The sidebar has the section; the list starts empty.
    await page.getByRole('link', { name: 'My customers' }).first().click();
    await expect(
        page.getByRole('heading', { name: 'My customers' }),
    ).toBeVisible();
    await expect(page.getByText('No customers yet.')).toBeVisible();

    // A new customer opens its page.
    await page.getByTestId('partner-customer-new').click();
    const create = page.getByRole('dialog', { name: 'New customer' });
    await create.getByLabel('Name', { exact: true }).fill(CUSTOMER.name);
    // A refused form keeps what was typed.
    await create.getByRole('button', { name: 'Create' }).click();
    await expect(create.getByText('Enter an external id')).toBeVisible();
    await expect(create.getByLabel('Name', { exact: true })).toHaveValue(
        CUSTOMER.name,
    );
    await create.getByLabel('External id').fill(CUSTOMER.externalId);
    await create.getByLabel('Display name').fill(CUSTOMER.display);
    await create.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText('The customer was created.')).toBeVisible();
    await expect(
        page.getByRole('heading', { name: CUSTOMER.display }),
    ).toBeVisible();
    await expect(page.getByTestId('partner-balance-available')).toContainText(
        '0',
    );

    // Credits need an expiry (the dialog suggests a year) and a reason.
    await page.getByTestId('partner-grant-open').click();
    const grant = page.getByRole('dialog', { name: 'Grant credits' });
    await grant.getByLabel('Credits').fill('250');
    await grant.getByTestId('partner-grant-submit').click();
    await expect(grant.getByText('Give a reason.')).toBeVisible();
    await grant.getByLabel('Reason').fill('December package');
    await grant.getByTestId('partner-grant-submit').click();
    await expect(page.getByText('250 credits were granted.')).toBeVisible();
    await expect(page.getByTestId('partner-balance-available')).toContainText(
        '250',
    );

    // A negative adjustment with a reason.
    await page.getByTestId('partner-adjust-open').click();
    const adjust = page.getByRole('dialog', { name: 'Adjust credits' });
    await adjust.getByLabel('Credits (+/−)').fill('-50');
    await adjust.getByLabel('Reason').fill('Wrong package');
    await adjust.getByTestId('partner-adjust-submit').click();
    await expect(page.getByText('The credits were adjusted.')).toBeVisible();
    await expect(page.getByTestId('partner-balance-available')).toContainText(
        '200',
    );

    // The lot and the history.
    await page.getByTestId('partner-tab-credits').click();
    await expect(page.getByTestId('partner-lot-row')).toHaveCount(1);
    await expect(page.getByTestId('partner-lot-row')).toContainText('200');
    await expect(page.getByTestId('partner-entry-row')).toHaveCount(2);
    await expect(
        page.getByTestId('partner-entry-row').filter({ hasText: 'Grant' }),
    ).toContainText('December package');

    // Limits.
    await page.getByRole('tab', { name: 'Overview' }).click();
    await page.getByLabel('Daily limit').fill('500');
    await page.getByTestId('partner-profile-save').click();
    await expect(page.getByText('The customer was saved.')).toBeVisible();
    expect(
        sql(
            `SELECT daily_limit FROM partner_customers WHERE external_id = '${CUSTOMER.externalId}'`,
        ),
    ).toBe('500');

    // Suspend and reactivate; the open tab stays.
    await page.getByTestId('partner-tab-credits').click();
    await page.getByTestId('partner-status-toggle').click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Suspend' })
        .click();
    await expect(page.getByText('The customer was suspended.')).toBeVisible();
    await expect(
        page.getByText('This customer is suspended: its sends are refused.'),
    ).toBeVisible();
    await page.getByTestId('partner-status-toggle').click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Reactivate' })
        .click();
    await expect(page.getByText('The customer was reactivated.')).toBeVisible();
    await expect(page.getByTestId('partner-tab-credits')).toHaveAttribute(
        'data-state',
        'active',
    );

    // The list shows the balance; search finds the customer.
    await page.getByRole('link', { name: 'My customers' }).first().click();
    const row = page.getByTestId('partner-customer-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(CUSTOMER.display);
    await expect(row).toContainText('200');

    // A taken external id opens the customer it belongs to and says so.
    await page.getByTestId('partner-customer-new').click();
    await create.getByLabel('External id').fill(CUSTOMER.externalId);
    await create.getByLabel('Name', { exact: true }).fill('Someone else');
    await create.getByRole('button', { name: 'Create' }).click();
    await expect(
        page.getByText('A customer with this external id exists already'),
    ).toBeVisible();
    await expect(
        page.getByRole('heading', { name: CUSTOMER.display }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'My customers' }).first().click();
    // The keyboard opens a customer too.
    await expect(
        row.getByRole('link', { name: CUSTOMER.display }),
    ).toHaveAttribute('href', /\/partner\/customers\/.+/);
    await page.getByTestId('partner-customer-search').fill('nobody-here');
    await page.getByTestId('partner-customer-search').press('Enter');
    await expect(
        page.getByText('No customer matches the filter.'),
    ).toBeVisible();
});

test('the usage report and its CSV', async ({ page }) => {
    test.skip(!PLATFORM.platformUrl, 'needs the shared app host');
    await signIn(page, OWNER.email);
    await page.goto(PLATFORM.platformUrl + '/partner/usage');
    await expect(page.getByRole('heading', { name: 'Usage' })).toBeVisible();
    await expect(page.getByTestId('partner-usage-messages')).toContainText('0');
    await expect(page.getByTestId('partner-usage-chart')).toBeVisible();
    await expect(page.getByTestId('partner-usage-row')).toContainText(
        CUSTOMER.display,
    );
    // Week grouping keeps the range.
    await page.getByRole('radio', { name: 'Week' }).click();
    await expect(page).toHaveURL(/group_by=week/);

    const href = await page
        .getByTestId('partner-usage-csv')
        .getAttribute('href');
    const csv = await page.request.get(PLATFORM.platformUrl + href);
    expect(csv.status()).toBe(200);
    expect(csv.headers()['content-type']).toContain('text/csv');
    const text = await csv.text();
    expect(text.split('\n')[0]).toContain('external_id');
    expect(text).toContain(CUSTOMER.externalId);
    expect(text).toMatch(/\ntotal,/);
});

test('the settings show the tariff and link API keys and webhooks', async ({
    page,
}) => {
    test.skip(!PLATFORM.platformUrl, 'needs the shared app host');
    await signIn(page, OWNER.email);
    await page.goto(PLATFORM.platformUrl + '/partner/settings');
    await expect(
        page.getByRole('heading', { name: 'Provider settings' }),
    ).toBeVisible();
    await expect(
        page.getByText('No approved templates on your WhatsApp accounts yet.'),
    ).toBeVisible();
    await page.getByLabel('Low credit threshold').fill('40');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(
        page.getByText('The warning settings were saved.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /^API keys/ })).toHaveAttribute(
        'href',
        '/settings/api-keys',
    );
});

test('a workspace without the partner feature has no provider section', async ({
    page,
}) => {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill('ari@example.com');
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole('link', { name: 'My customers' })).toHaveCount(
        0,
    );
    const r = await page.goto('/partner/customers');
    expect(r?.status()).toBe(404);
});

test('the platform admin sees the provider in the provider report', async ({
    page,
}) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/providers/report');
    await expect(
        page.getByRole('heading', { name: 'Provider report' }),
    ).toBeVisible();
    const row = page
        .getByTestId('provider-report-row')
        .filter({ hasText: COMPANY });
    await expect(row).toBeVisible();
    await row.click();
    await expect(page.getByRole('heading', { name: COMPANY })).toBeVisible();
    await expect(page.getByTestId('provider-detail-messages')).toContainText(
        '0',
    );
    // The chart and the top customers say the period is empty.
    await expect(page.getByTestId('provider-detail-chart')).toContainText(
        'No sends in this period.',
    );
    await expect(
        page
            .getByTestId('provider-detail-top')
            .getByText('No sends in this period.'),
    ).toBeVisible();
    await expect(
        page.getByRole('link', { name: 'Open company' }),
    ).toHaveAttribute('href', /\/tenants\//);
});
