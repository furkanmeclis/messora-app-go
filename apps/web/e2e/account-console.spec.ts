import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, platformCode, signInAdmin, waitForMail } from './platform';

/**
 * Account, billing and admin panel screens of one company: its owner
 * cancels the subscription and takes that back, exports one contact's data,
 * and sees the provider warnings; a platform admin resets a member's
 * two-factor sign-in and sees what is not set up; a sign-up from a plan
 * card starts the trial with that plan. With CONSOLE_SCREENS set,
 * screenshots (light and dark, desktop and phone) go to that directory.
 * Needs identity.spec.ts first (a password hash, the admin's second factor).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const APP = PLATFORM.platformUrl;
const PASSWORD = 'Another-strong-pass-73';
const RUN = Date.now().toString(36);
const PLAN = 'provider-console-e2e';
const SLUG = `console-${RUN}`;
const OWNER = { email: `console-owner-${RUN}@example.com`, name: 'Oya Owner' };
const MEMBER = {
    email: `console-member-${RUN}@example.com`,
    name: 'Mert Member',
};
const CONTACT = `Zeynep ${RUN}`;
const SCREENS = process.env.CONSOLE_SCREENS;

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

async function shoot(page: Page, name: string) {
    if (!SCREENS) return;
    const size = page.viewportSize()!;
    for (const [device, width] of [
        ['desktop', size.width],
        ['phone', 390],
    ] as const) {
        await page.setViewportSize({ width, height: size.height });
        for (const scheme of ['light', 'dark'] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            await page.waitForTimeout(300);
            await page.screenshot({
                path: `${SCREENS}/${name}-${device}-${scheme}.png`,
            });
        }
    }
    await page.setViewportSize(size);
    await page.emulateMedia({ colorScheme: 'light' });
}

async function signIn(page: Page, email = OWNER.email) {
    await page.goto(APP + '/login');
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
    sql(`
        INSERT INTO plans (key, name_tr, name_en, sort_order, limits, features, active, public)
        VALUES ('${PLAN}', 'Konsol E2E', 'Console E2E', 91, '{}', '{"partner": true}', true, false)
        ON CONFLICT (key) DO UPDATE SET active = true, features = plans.features || '{"partner": true}'::jsonb;
        INSERT INTO tenants (slug, name, subscription_status, trial_ends_at, plan_key)
        VALUES ('${SLUG}', 'Console E2E', 'trial', now() + interval '10 days', '${PLAN}');
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT e, n, password_hash, now() FROM users,
            (VALUES ('${OWNER.email}', '${OWNER.name}'), ('${MEMBER.email}', '${MEMBER.name}')) v(e, n)
        WHERE email = 'ari@example.com';
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = '${SLUG}'
          AND (u.email, r.key) IN (('${OWNER.email}', 'owner'), ('${MEMBER.email}', 'agent'));
        INSERT INTO contacts (tenant_id, name, phone_e164)
        SELECT id, '${CONTACT}', '+905321119988' FROM tenants WHERE slug = '${SLUG}';`);
});

test('the owner cancels the subscription and takes it back', async ({
    page,
}) => {
    await signIn(page);
    await page.goto(APP + '/settings/billing');
    const cancel = page.getByTestId('subscription-cancel');
    // By keyboard: the facts first, and Escape changes nothing.
    await cancel.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('subscription-cancel-facts')).toContainText(
        'read-only on',
    );
    await shoot(page, 'cancel-dialog');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('subscription-ending')).toHaveCount(0);
    await cancel.click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Cancel subscription' })
        .click();
    await expect(page.getByTestId('subscription-ending')).toContainText(
        'is cancelled and ends on',
    );
    await waitForMail(OWNER.email, /Your subscription was cancelled/);
    await shoot(page, 'cancelled');

    await page.getByTestId('subscription-resume').click();
    await expect(page.getByTestId('subscription-ending')).toHaveCount(0);
    await expect(cancel).toBeVisible();
    await waitForMail(OWNER.email, /cancellation was taken back/);
});

test("the owner exports one contact's data", async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page);
    await page.goto(APP + '/settings/privacy');
    await expect(page.getByTestId('contact-export-start')).toBeDisabled();
    await page.getByTestId('contact-export-search').fill(CONTACT);
    await page.getByTestId('contact-export-option').click();
    await expect(page.getByTestId('contact-export-chosen')).toContainText(
        CONTACT,
    );
    await page.getByTestId('contact-export-start').click();
    const row = page.getByTestId('contact-export-row');
    await expect(row).toHaveAttribute('data-status', 'ready', {
        timeout: 90_000,
    });
    await row.scrollIntoViewIfNeeded();
    await shoot(page, 'contact-export');
    const download = page.waitForEvent('download');
    await row.getByTestId('contact-export-download').click();
    const file = readFileSync(await (await download).path());
    // A ZIP with the report and the machine-readable file.
    expect(file.subarray(0, 2).toString()).toBe('PK');
    expect(file.includes('report.html')).toBe(true);
    expect(file.includes('data.json')).toBe(true);
});

test('the provider sets its thresholds and sees the warnings', async ({
    page,
}) => {
    await signIn(page);
    await page.goto(APP + '/partner/settings');
    await page.getByLabel('Low credit threshold').fill('50');
    const failed = page.locator('#partner-failed-threshold');
    await failed.fill('5');
    await failed.press('Enter');
    await expect(
        page.getByText('The warning settings were saved.'),
    ).toBeVisible();
    await page.reload();
    await expect(failed).toHaveValue('5');
    await shoot(page, 'partner-thresholds');
    sql(`INSERT INTO partner_customers (tenant_id, external_id, name, display_name, credit_low_notified)
        SELECT id, 'low-1', 'Low One', 'Low One', true FROM tenants WHERE slug = '${SLUG}';`);
    await page.goto(APP + '/partner/customers');
    await expect(page.getByTestId('partner-warning-credit')).toContainText(
        'below the threshold',
    );
    await expect(page.getByTestId('partner-warning-failed')).toHaveCount(0);
    await shoot(page, 'partner-warnings');
});

test('an account with two-factor sign-in joins another company with a code', async ({
    page,
}) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    const recovery = 'k7q2m-x9ft4'; // gitleaks:allow (test fixture)
    sql(`
        UPDATE users SET totp_secret_enc = '\\x00', totp_confirmed_at = now() WHERE email = '${MEMBER.email}';
        INSERT INTO user_recovery_codes (user_id, code_hash)
        SELECT id, sha256(convert_to('${recovery}', 'UTF8')) FROM users WHERE email = '${MEMBER.email}';
        INSERT INTO user_invitations (tenant_id, email, role_id, token_hash, expires_at)
        SELECT m.tenant_id, '${MEMBER.email}', r.id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
        FROM roles r, tenant_memberships m JOIN users u ON u.id = m.user_id
        WHERE r.key = 'agent' AND u.email = 'ari@example.com' LIMIT 1;`);
    const workspace = sql(
        `SELECT tenant_id FROM user_invitations WHERE email = '${MEMBER.email}'`,
    );
    await page.goto(`${APP}/invite?token=${token}&workspace=${workspace}`);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.keyboard.press('Enter');
    const code = page.getByLabel(/recovery code/);
    await expect(code).toBeVisible();
    await shoot(page, 'invite-code');
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await code.fill(recovery);
    await page.keyboard.press('Enter');
    await expect(page).not.toHaveURL(/\/invite/);
    await waitForMail(MEMBER.email, /recovery code was used/i);
});

test("a platform admin resets a member's two-factor sign-in", async ({
    page,
}) => {
    test.setTimeout(120_000);
    sql(
        `UPDATE users SET totp_secret_enc = '\\x00', totp_confirmed_at = now() WHERE email = '${MEMBER.email}';`,
    );
    const id = sql(`SELECT id FROM users WHERE email = '${MEMBER.email}'`);
    // The first admin has the permission.
    await signInAdmin(page, { email: PLATFORM.email });
    await page.goto(`${PLATFORM.adminUrl}/users/${id}`);
    await page.getByTestId('reset-two-factor').click();
    const dialog = page.getByTestId('mfa-reset');
    const next = page.getByTestId('mfa-reset-next');
    await dialog
        .getByLabel('How was the identity checked?')
        .fill('Called back on the registered number');
    await dialog.getByLabel('Reason').fill('short');
    await expect(next).toBeDisabled();
    await dialog.getByLabel('Reason').fill('Lost the phone and the codes');
    await shoot(page, 'mfa-reset');
    await next.click();
    const code = dialog.getByLabel('Code from your authenticator app');
    await code.fill('000000');
    await page.getByTestId('mfa-reset-confirm').click();
    await expect(page.getByTestId('mfa-reset-error')).toBeVisible();
    await code.fill(await platformCode(page));
    await page.getByTestId('mfa-reset-confirm').click();
    await expect(page.getByTestId('mfa-reset-done')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('reset-two-factor')).toHaveCount(0);

    expect(
        sql(
            `SELECT totp_confirmed_at IS NULL AND password_reset_required FROM users WHERE id = '${id}'`,
        ),
    ).toBe('t');
    await waitForMail(MEMBER.email, /two-factor|two-step/i);
    await waitForMail(MEMBER.email, /password/i);
});

test('the admin panel says what is not set up', async ({ page }) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/');
    // The stack has no backup probe.
    const setup = page.getByTestId('overview-setup');
    await expect(setup).toBeVisible();
    await expect(page.getByText('Everything works')).toHaveCount(0);
    await expect(setup.getByTestId('setup-backup_check')).toBeVisible();
    await setup.scrollIntoViewIfNeeded();
    await shoot(page, 'overview-setup');
});

test("a sign-up from a plan card starts with that plan's limits", async ({
    page,
}) => {
    const wanted = sql(
        `SELECT key FROM plans WHERE active AND public AND key NOT IN ('growth', 'enterprise') ORDER BY sort_order LIMIT 1`,
    );
    for (const [plan, expected] of [
        [wanted, wanted],
        [PLAN, 'growth'], // not offered to the public
    ]) {
        const email = `plan-${plan}-${RUN}@example.com`;
        await page.context().clearCookies();
        await page.goto(`${APP}/signup?plan=${plan}`);
        await page.getByLabel('Full name').fill('Pelin Plan');
        await page.getByLabel('Work e-mail').fill(email);
        await page
            .getByLabel('Password', { exact: true })
            .fill('Sunny-meadow-lantern-58'); // gitleaks:allow (test fixture)
        await page.getByLabel('Company name').fill(`Plan ${plan} ${RUN}`);
        await page.getByRole('checkbox').click();
        await page.getByRole('button', { name: 'Create account' }).click();
        await expect(
            page.getByRole('heading', { name: 'Check your e-mail' }),
        ).toBeVisible();
        expect(
            sql(`SELECT t.plan_key FROM tenants t
                JOIN tenant_memberships m ON m.tenant_id = t.id
                JOIN users u ON u.id = m.user_id WHERE u.email = '${email}'`),
        ).toBe(expected);
    }
});
