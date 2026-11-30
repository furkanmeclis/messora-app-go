import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The referral programme. A company ("zeta", a fixture) opens Settings →
 * Referrals and finds its code, its sign-up link and the companies it
 * invited with their status (one paid and on hold, one the platform
 * reviews, which it also sees as on hold). The sign-up page opened with the
 * link says the visitor was invited, without naming who. The platform admin
 * approves the referral waiting in the review queue.
 * Needs identity.spec.ts first (the admin's second factor, a password).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const APP = PLATFORM.platformUrl;
const USER = { email: 'zed@example.com', password: 'Another-strong-pass-73' };
const CODE = 'E2EZETA1';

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
    // The programme switched on; the inviting company with a member who
    // reads settings and its code; two invited companies (one paid and on
    // hold, one in review).
    sql(`
        INSERT INTO platform_settings (key, value) VALUES ('referral_programme', '{"enabled": true, "referee_trial_days": 7,
            "referee_discount_code": null, "hold_days": 14, "monthly_cap": 10, "ip_window_days": 30, "daily_signup_threshold": 5,
            "tiers": [{"referrals": 1, "reward": {"kind": "ai_credits", "credits": 500}},
                      {"referrals": 10, "reward": {"kind": "period_extension", "months": 1}}]}')
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
        INSERT INTO tenants (slug, name, subscription_status, trial_ends_at, plan_key) VALUES
            ('zeta', 'Zeta E2E', 'trial', now() + interval '10 days', 'growth'),
            ('eta', 'Eta Kahve', 'active', NULL, 'growth'),
            ('theta', 'Theta Gıda', 'active', NULL, 'growth')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO roles (key, name, rank) VALUES ('e2e_reader', 'Reader (E2E)', 20)
        ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO role_permissions (role_id, permission_key)
        SELECT r.id, 'settings.read' FROM roles r WHERE r.key = 'e2e_reader' ON CONFLICT DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${USER.email}', 'Zed Reader', password_hash, now() FROM users WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = 'zeta' AND u.email = '${USER.email}' AND r.key = 'e2e_reader'
        ON CONFLICT DO NOTHING;
        INSERT INTO referral_codes (tenant_id, code) SELECT id, '${CODE}' FROM tenants WHERE slug = 'zeta'
        ON CONFLICT DO NOTHING;
        INSERT INTO referrals (tenant_id, referee_tenant_id, code, status, flags, signup_ip, email_domain, first_paid_at, hold_until)
        SELECT z.id, e.id, '${CODE}', 'on_hold', '{}', '198.51.100.10', 'eta.test', now() - interval '1 day', now() + interval '13 days'
        FROM tenants z, tenants e WHERE z.slug = 'zeta' AND e.slug = 'eta'
        ON CONFLICT (referee_tenant_id) DO NOTHING;
        INSERT INTO referrals (tenant_id, referee_tenant_id, code, status, flags, signup_ip, email_domain, first_paid_at, hold_until)
        SELECT z.id, e.id, '${CODE}', 'review', '{repeat_ip}', '198.51.100.10', 'theta.test', now() - interval '15 days', now() - interval '1 day'
        FROM tenants z, tenants e WHERE z.slug = 'zeta' AND e.slug = 'theta'
        ON CONFLICT (referee_tenant_id) DO NOTHING;`);
});

test('a company sees its code, link and the companies it invited', async ({
    page,
}) => {
    await signIn(page);
    await page.goto(APP + '/settings/referrals');
    await expect(page.getByTestId('referral-code')).toHaveText(CODE);
    await expect(page.getByTestId('referral-link')).toContainText(
        `/signup?invite=${CODE}`,
    );
    await expect(page.getByTestId('referral-progress')).toContainText(
        '0 paying referrals so far',
    );
    const rows = page.getByTestId('referral-row');
    await expect(rows).toHaveCount(2);
    // Names are masked; the review is shown as on hold.
    const eta = rows.filter({ hasText: 'Et** Ka**' });
    await expect(eta.getByTestId('referral-status')).toHaveAttribute(
        'data-status',
        'on_hold',
    );
    await expect(eta).toContainText('Counts on');
    await expect(
        rows.filter({ hasText: 'Th** Gı**' }).getByTestId('referral-status'),
    ).toHaveAttribute('data-status', 'on_hold');
    await expect(page.getByText('Theta Gıda')).toHaveCount(0);
});

test('the sign-up link says the visitor was invited, not by whom', async ({
    page,
}) => {
    await page.goto(`${APP}/signup?invite=${CODE.toLowerCase()}`);
    const note = page.getByTestId('signup-invited');
    await expect(note).toContainText('You were invited by a Messora customer.');
    await expect(note).toContainText('7 extra trial days');
    await expect(page.getByText('Zeta E2E')).toHaveCount(0);
    await expect(page.locator('input[name="referral_code"]')).toHaveValue(CODE);
    await page.goto(`${APP}/signup?invite=NOSUCH99`);
    await expect(page.getByTestId('signup-invited')).toHaveCount(0);
});

test('the platform admin approves a referral from the review queue', async ({
    page,
}) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/referrals');
    const row = page.locator(
        '[data-testid="admin-referral"][data-referee="theta"]',
    );
    await expect(row).toBeVisible();
    await expect(row).toContainText('Address used by another invitee');
    await row.getByTestId('admin-referral-approve').click();
    await page.getByLabel('Note (optional)').fill('Different companies');
    await page.getByTestId('admin-referral-confirm').click();
    await expect(page.getByText('Referral approved.')).toBeVisible();
    await expect(row).toHaveCount(0);
    expect(
        sql(
            `SELECT status FROM referrals WHERE referee_tenant_id = (SELECT id FROM tenants WHERE slug = 'theta')`,
        ),
    ).toBe('qualified');
    // Tier 1 is reached: the reward is recorded for the inviting company.
    expect(
        sql(
            `SELECT status FROM referral_rewards WHERE tier = 1 AND tenant_id = (SELECT id FROM tenants WHERE slug = 'zeta')`,
        ),
    ).toBe('granted');
    await page.getByTestId('referrals-tab-settings').click();
    await expect(page.getByTestId('referral-settings-enabled')).toBeChecked();
});
