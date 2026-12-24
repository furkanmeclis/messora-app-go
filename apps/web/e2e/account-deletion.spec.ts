import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin, waitForMail } from './platform';

/**
 * Self-service account deletion. A member of one workspace ("deniz", opened
 * here as a fixture) deletes the account on the profile page: the password
 * and the confirmation, every session ends and the sign-in page explains
 * how to cancel. The platform admin sees the scheduled deletion, and
 * signing in again cancels it. Needs identity.spec.ts first (a password
 * hash).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SLUG = 'echo-deletion';
const APP = PLATFORM.platformUrl;
const USER = {
    email: 'deniz.delete@example.com',
    password: 'Another-strong-pass-73',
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

function latestStatus(): string {
    return sql(`
        SELECT d.status FROM account_deletions d JOIN users u ON u.id = d.user_id
        WHERE u.email = '${USER.email}' ORDER BY d.requested_at DESC LIMIT 1`);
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
    // A workspace member with a custom role (no mandatory second factor):
    // the workspace has another owner, so the account only leaves it.
    sql(`
        INSERT INTO tenants (slug, name) VALUES ('${SLUG}', 'Echo E2E')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO roles (key, name, rank) VALUES ('e2e_member', 'Member (E2E)', 20)
        ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO role_permissions (role_id, permission_key)
        SELECT r.id, 'settings.read' FROM roles r WHERE r.key = 'e2e_member'
        ON CONFLICT DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at, locale)
        SELECT '${USER.email}', 'Deniz Delete', password_hash, now(), 'en' FROM users WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = '${SLUG}' AND u.email = '${USER.email}' AND r.key = 'e2e_member'
        ON CONFLICT DO NOTHING;
        UPDATE account_deletions SET status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin'
        WHERE status = 'scheduled' AND user_id = (SELECT id FROM users WHERE email = '${USER.email}');`);
});

test('the person schedules the deletion of the account', async ({ page }) => {
    await signIn(page);
    await page.goto(APP + '/account/profile');
    const section = page.getByTestId('account-deletion');
    await expect(section).toBeVisible();
    await section.getByTestId('account-deletion-open').click();
    const form = page.getByTestId('account-deletion-form');
    await expect(
        form.getByTestId(`account-deletion-workspace-${SLUG}`),
    ).toContainText('You leave this workspace');
    await form.getByLabel('Password', { exact: true }).fill(USER.password);
    // Not confirmed yet: the request cannot be sent.
    await expect(form.getByTestId('account-deletion-submit')).toBeDisabled();
    await form.getByTestId('account-deletion-confirm').click();
    await form.getByTestId('account-deletion-submit').click();
    await expect(page).toHaveURL(/\/login\?account_deleted=1/);
    await expect(
        page.getByText('Your account is scheduled for deletion'),
    ).toBeVisible();
    expect(latestStatus()).toBe('scheduled');
    await waitForMail(USER.email, /will be deleted on|tarihinde silinecek/);
    // Every session ended: the panel asks to sign in again.
    await page.goto(APP + '/account/profile');
    await expect(page).toHaveURL(/\/login/);
});

test('the platform admin sees the scheduled deletion', async ({ page }) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/account-deletions?status=scheduled');
    const row = page
        .getByTestId('admin-account-deletion')
        .filter({ hasText: USER.email })
        .first();
    await expect(row.getByTestId('account-deletion-status')).toHaveAttribute(
        'data-status',
        'scheduled',
    );
    await expect(row).toContainText('Echo E2E');
    // The details open in a dialog.
    await row.getByTestId('account-deletion-status').click();
    const details = page.getByTestId('detail-dialog');
    await expect(details).toContainText(USER.email);
    await expect(
        details.getByRole('link', { name: 'Open account' }),
    ).toHaveAttribute('href', /\/users\//);
});

test('signing in again cancels the deletion', async ({ page }) => {
    await signIn(page);
    await expect.poll(latestStatus).toBe('cancelled');
    await page.goto(APP + '/account/profile');
    await expect(page.getByTestId('account-deletion-cancelled')).toBeVisible();
    await waitForMail(USER.email, /was cancelled|iptal edildi/);
});
