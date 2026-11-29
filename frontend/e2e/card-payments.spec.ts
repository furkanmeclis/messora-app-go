import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, platformSecret } from './platform';
import { totp } from './totp';

/**
 * Phase 18 P1: card payments through PayTR in test mode, against the fake
 * PayTR of the E2E stack (`messora fake-meta`, docker-compose.e2e.yml).
 * The platform admin enters the merchant (id, key, salt, test mode); a
 * company on trial ("delta", a fixture) chooses a plan, pays the proforma
 * by card on PayTR's page in the dialog and keeps the card; PayTR's
 * callback marks the proforma paid, the return page says so and the card
 * is listed. The admin sees the callback in the log.
 * Needs identity.spec.ts first (the admin's second factor, a password).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SLUG = 'delta';
const APP = PLATFORM.platformUrl;
const USER = { email: 'dora@example.com', password: 'Another-strong-pass-73' };
// The fake PayTR's merchant (docker-compose.e2e.yml).
const MERCHANT = {
    id: '900100',
    key: 'e2e-paytr-merchant-key',
    salt: 'e2e-paytr-merchant-salt',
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
        { cwd: '..', input: query, encoding: 'utf8' },
    ).trim();
}

async function signIn(page: Page) {
    await page.goto(APP + '/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
}

async function adminSignIn(page: Page) {
    await page.goto(PLATFORM.adminUrl + '/login');
    await page.getByLabel('E-mail').fill(PLATFORM.email);
    await page.getByLabel('Password', { exact: true }).fill(PLATFORM.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login\/verify$/);
    for (let attempt = 0; ; attempt++) {
        await page
            .getByLabel('Digit 1 of 6')
            .fill(totp(platformSecret().secret, Date.now()));
        await page.getByRole('button', { name: 'Verify' }).click();
        const ok = await page
            .getByRole('heading', { name: 'Overview' })
            .waitFor({ timeout: 5_000 })
            .then(() => true)
            .catch(() => false);
        if (ok) break;
        if (attempt > 0) throw new Error('platform admin sign-in failed');
        await page.waitForTimeout(31_000 - (Date.now() % 30_000));
    }
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    // The seller (billing.spec.ts enters it through the panel) and a
    // company on trial with its invoice details and one billing member.
    sql(`
        INSERT INTO platform_settings (key, value) VALUES ('billing_seller', '{"company_name": "Messora Teknoloji A.Ş.",
            "tax_office": "Beşiktaş", "tax_number": "9876543210", "address": "Levent, İstanbul", "email": "", "phone": "",
            "website": "", "invoice_note": "", "bank_accounts": [{"bank_name": "Örnek Bank",
            "account_holder": "Messora Teknoloji A.Ş.", "iban": "TR330006100519786457841326"}]}')
        ON CONFLICT (key) DO NOTHING;
        INSERT INTO tenants (slug, name, subscription_status, trial_ends_at, plan_key)
        VALUES ('${SLUG}', 'Delta E2E', 'trial', now() + interval '10 days', 'growth')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at, is_primary)
        SELECT id, '${SLUG}.${PLATFORM.baseDomain}', 'subdomain', now(), true FROM tenants WHERE slug = '${SLUG}'
        ON CONFLICT (hostname) DO NOTHING;
        INSERT INTO billing_profiles (tenant_id, kind, title, tax_office, tax_number, address, email)
        SELECT id, 'company', 'Delta Gıda Ltd. Şti.', 'Kadıköy', '1234567890', 'Moda Cd. 1, Kadıköy', 'muhasebe@delta.test'
        FROM tenants WHERE slug = '${SLUG}' ON CONFLICT (tenant_id) DO NOTHING;
        INSERT INTO roles (key, name, rank) VALUES ('e2e_biller', 'Biller (E2E)', 25)
        ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO role_permissions (role_id, permission_key)
        SELECT r.id, k FROM roles r, unnest(ARRAY['settings.read', 'settings.update']) k
        WHERE r.key = 'e2e_biller' ON CONFLICT DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${USER.email}', 'Dora Biller', password_hash, now() FROM users WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = '${SLUG}' AND u.email = '${USER.email}' AND r.key = 'e2e_biller'
        ON CONFLICT DO NOTHING;`);
});

test('the admin sets PayTR up in test mode', async ({ page }) => {
    await adminSignIn(page);
    await page.goto(PLATFORM.adminUrl + '/paytr');
    const form = page.getByTestId('paytr-form');
    await form.getByTestId('paytr-merchant-id').fill(MERCHANT.id);
    await form.getByTestId('paytr-merchant-key').fill(MERCHANT.key);
    await form.getByTestId('paytr-merchant-salt').fill(MERCHANT.salt);
    if (
        (await form
            .getByTestId('paytr-test-mode')
            .getAttribute('data-state')) !== 'checked'
    ) {
        await form.getByTestId('paytr-test-mode').click();
    }
    if (
        (await form.getByTestId('paytr-enabled').getAttribute('data-state')) !==
        'checked'
    ) {
        await form.getByTestId('paytr-enabled').click();
    }
    await form.getByTestId('paytr-save').click();
    await expect(page.getByText('PayTR settings saved.')).toBeVisible();
    await expect(form.getByTestId('paytr-callback-url')).toHaveValue(
        /\/webhooks\/paytr$/,
    );
    // The secrets are never shown again.
    await page.reload();
    await expect(page.getByTestId('paytr-merchant-key')).toHaveValue('');
});

test('a company pays its proforma by card and keeps the card', async ({
    page,
}) => {
    await signIn(page);
    await page.goto(APP + '/settings/billing');
    await expect(page.getByTestId('billing-status')).toHaveAttribute(
        'data-status',
        'trial',
    );
    await page
        .locator('[data-testid="billing-plan-option"][data-plan="growth"]')
        .getByTestId('choose-plan')
        .click();
    await expect(page.getByTestId('plan-change-result')).toBeVisible();
    const card = page.getByTestId('proforma-card').first();
    await card.getByTestId('pay-by-card').click();
    await expect(page.getByTestId('store-card')).toBeChecked();
    await page.getByTestId('card-continue').click();
    const frame = page.frameLocator('[data-testid="paytr-frame"]');
    await expect(frame.getByTestId('fake-paytr-amount')).toContainText(
        '3588.00',
    );
    await frame.getByTestId('fake-paytr-pay').click();
    // PayTR's frame goes on to /payment/return, which takes the window
    // to the signed-in result page.
    await expect(page).toHaveURL(/\/settings\/billing\/payment-success/);
    await expect(page.getByTestId('payment-result')).toHaveAttribute(
        'data-state',
        'paid',
    );
    await page.getByRole('link', { name: 'Back to billing' }).click();
    await expect(page.getByTestId('billing-status')).toHaveAttribute(
        'data-status',
        'active',
    );
    await expect(page.getByTestId('no-open-proformas')).toBeVisible();
    await expect(
        page.locator('[data-testid="saved-card"][data-last4="4358"]'),
    ).toBeVisible();
    // Automatic renewal can be switched on with the saved card.
    await page.getByTestId('auto-renew').click();
    await expect(page.getByText('Automatic renewal is on.')).toBeVisible();
});

test('the admin sees the callback and the card payment', async ({ page }) => {
    await adminSignIn(page);
    await page.goto(PLATFORM.adminUrl + '/paytr/callbacks');
    await expect(
        page
            .getByTestId('paytr-callback')
            .first()
            .getByTestId('callback-outcome'),
    ).toHaveAttribute('data-outcome', 'processed');
    await page.goto(PLATFORM.adminUrl + '/card-payments');
    await expect(
        page.getByTestId('card-payment').first().getByText('Delta E2E'),
    ).toBeVisible();
});
