import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * Discount and bonus codes. The platform admin creates a 25 % discount
 * code in the admin panel; a company on trial ("epsilon", a fixture)
 * applies it in the plan choice, sees the discounted price and gets a
 * proforma with the discount as a line of its own; then it redeems a
 * bonus code (AI credits) under Redeem a code and finds it in its codes.
 * Needs identity.spec.ts first (the admin's second factor, a password).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SLUG = 'epsilon';
const APP = PLATFORM.platformUrl;
const USER = { email: 'eda@example.com', password: 'Another-strong-pass-73' };
const CODE = 'E2EBAHAR25';
const BONUS = 'E2EKREDI';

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

async function signIn(page: Page) {
    await page.goto(APP + '/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    // The seller, a company on trial with its invoice details and one
    // billing member, and a bonus code.
    sql(`
        INSERT INTO platform_settings (key, value) VALUES ('billing_seller', '{"company_name": "Messora Teknoloji A.Ş.",
            "tax_office": "Beşiktaş", "tax_number": "9876543210", "address": "Levent, İstanbul", "email": "", "phone": "",
            "website": "", "invoice_note": "", "bank_accounts": [{"bank_name": "Örnek Bank",
            "account_holder": "Messora Teknoloji A.Ş.", "iban": "TR330006100519786457841326", "currency": "USD"}]}')
        ON CONFLICT (key) DO NOTHING;
        -- A TL price rate of 1: a buyer in Türkiye pays the dollar list in TL.
        INSERT INTO try_price_rates (rate, source, valid_from, next_update_on, note)
        SELECT 1, 'manual', '2000-01-01T00:00:00Z', '2000-01-16', 'e2e'
        WHERE NOT EXISTS (SELECT 1 FROM try_price_rates);
        INSERT INTO tenants (slug, name, subscription_status, trial_ends_at, plan_key)
        VALUES ('${SLUG}', 'Epsilon E2E', 'trial', now() + interval '10 days', 'growth')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at, is_primary)
        SELECT id, '${SLUG}.${PLATFORM.baseDomain}', 'subdomain', now(), true FROM tenants WHERE slug = '${SLUG}'
        ON CONFLICT (hostname) DO NOTHING;
        INSERT INTO billing_profiles (tenant_id, kind, title, tax_office, tax_number, address, email)
        SELECT id, 'company', 'Epsilon Gıda Ltd. Şti.', 'Kadıköy', '1234567890', 'Moda Cd. 1, Kadıköy', 'muhasebe@epsilon.test'
        FROM tenants WHERE slug = '${SLUG}' ON CONFLICT (tenant_id) DO NOTHING;
        INSERT INTO roles (key, name, rank) VALUES ('e2e_biller', 'Biller (E2E)', 25)
        ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO role_permissions (role_id, permission_key)
        SELECT r.id, k FROM roles r, unnest(ARRAY['settings.read', 'settings.update']) k
        WHERE r.key = 'e2e_biller' ON CONFLICT DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${USER.email}', 'Eda Biller', password_hash, now() FROM users WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = '${SLUG}' AND u.email = '${USER.email}' AND r.key = 'e2e_biller'
        ON CONFLICT DO NOTHING;
        INSERT INTO promo_codes (code, kind, credits) VALUES ('${BONUS}', 'ai_credits', 250)
        ON CONFLICT (code) DO NOTHING;`);
});

test('the admin creates a discount code', async ({ page }) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/codes');
    await page.getByTestId('new-code').click();
    await page.getByTestId('code-name').fill(CODE.toLowerCase());
    await page.getByLabel('Percent').fill('25');
    await page.getByTestId('code-save').click();
    await expect(page.getByText('Code created.')).toBeVisible();
    const row = page.getByTestId('promo-code').filter({ hasText: CODE });
    await expect(row).toBeVisible();
    await expect(row).toContainText('25% off');
});

test('a company applies the code at checkout', async ({ page }) => {
    await signIn(page);
    // The API keeps the billing settings for 30 s: the seller inserted in
    // beforeAll may not be seen at once.
    await expect(async () => {
        await page.goto(APP + '/settings/billing');
        await expect(
            page.getByText('Payments are not set up yet.'),
        ).toHaveCount(0);
    }).toPass({ timeout: 45_000, intervals: [2_000, 5_000] });
    await page.getByTestId('checkout-code').fill(CODE.toLowerCase());
    await page.getByTestId('checkout-code-apply').click();
    await expect(page.getByTestId('checkout-code-applied')).toContainText(CODE);
    const growth = page.locator(
        '[data-testid="billing-plan-option"][data-plan="growth"]',
    );
    await expect(growth.getByTestId('plan-price-before')).toBeVisible();
    await growth.getByTestId('choose-plan').click();
    await expect(page.getByTestId('plan-change-result')).toBeVisible();
    const card = page.getByTestId('proforma-card').first();
    await expect(card.getByTestId('proforma-discount')).toContainText('-');
    expect(
        sql(
            `SELECT status FROM promo_redemptions WHERE code = '${CODE}' AND tenant_id = (SELECT id FROM tenants WHERE slug = '${SLUG}')`,
        ),
    ).toBe('reserved');
});

test('a company redeems a bonus code', async ({ page }) => {
    await signIn(page);
    await page.goto(APP + '/settings/billing');
    await page.getByTestId('redeem-code').fill(BONUS.toLowerCase());
    await page.getByTestId('redeem-code-submit').click();
    await expect(page.getByText(`Code ${BONUS} redeemed`)).toBeVisible();
    await expect(
        page.getByTestId('redemptions').locator(`[data-code="${BONUS}"]`),
    ).toContainText('250 AI credits');
});
