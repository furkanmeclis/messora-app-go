import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * Company data requests. A company ("delta", opened here as a
 * fixture) asks for an export of its data on Settings → Data and privacy
 * (declarations and the account password), the platform admin approves it
 * in the Data requests queue, the export job builds the encrypted ZIP and
 * the company sees the ZIP's password after entering its account password
 * again, next to the download link. Needs identity.spec.ts first (the
 * admin's second factor, a password hash).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SLUG = 'delta-privacy';
// Used at the shared app host (like billing.spec.ts's company).
const APP = PLATFORM.platformUrl;
const USER = { email: 'dilan@example.com', password: 'Another-strong-pass-73' };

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
    // A company with one member who may make data requests (a custom role
    // with privacy.manage: no mandatory second factor). Exports wait for
    // approval (the default).
    sql(`
        INSERT INTO tenants (slug, name) VALUES ('${SLUG}', 'Delta E2E')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO tenant_domains (tenant_id, hostname, kind, verified_at, is_primary)
        SELECT id, '${SLUG}.${PLATFORM.baseDomain}', 'subdomain', now(), true FROM tenants WHERE slug = '${SLUG}'
        ON CONFLICT (hostname) DO NOTHING;
        INSERT INTO roles (key, name, rank) VALUES ('e2e_privacy', 'Privacy (E2E)', 25)
        ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO role_permissions (role_id, permission_key)
        SELECT r.id, k FROM roles r, unnest(ARRAY['settings.read', 'privacy.manage']) k
        WHERE r.key = 'e2e_privacy' ON CONFLICT DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${USER.email}', 'Dilan Data', password_hash, now() FROM users WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = '${SLUG}' AND u.email = '${USER.email}' AND r.key = 'e2e_privacy'
        ON CONFLICT DO NOTHING;`);
});

test('the company asks for an export of its data', async ({ page }) => {
    await signIn(page);
    await page.goto(APP + '/settings/privacy');
    await expect(
        page.getByRole('heading', { name: 'Data and privacy' }).first(),
    ).toBeVisible();
    await page.getByTestId('data-request-new').click();
    const form = page.getByTestId('data-request-form');
    await form.getByTestId('data-request-kind-export').click();
    const boxes = form.locator('[data-testid^="data-request-declaration-"]');
    expect(await boxes.count()).toBeGreaterThan(0);
    // Not every declaration: the request cannot be sent.
    await form.getByLabel('Account password').fill(USER.password);
    await expect(form.getByTestId('data-request-submit')).toBeDisabled();
    for (const box of await boxes.all()) await box.click();
    await form.getByTestId('data-request-submit').click();
    await expect(page.getByText('Your request was received.')).toBeVisible();
    const request = page
        .locator('[data-testid="data-request"][data-kind="export"]')
        .first();
    await expect(request.getByTestId('data-request-status')).toHaveAttribute(
        'data-status',
        'pending_approval',
    );
});

test('the platform admin approves it', async ({ page }) => {
    await signInAdmin(page);
    await page.goto(
        PLATFORM.adminUrl + '/data-requests?status=pending_approval',
    );
    const row = page
        .locator(`[data-testid="admin-data-request"][data-tenant="${SLUG}"]`)
        .first();
    await row.locator('summary').click();
    await row.getByTestId('admin-data-request-approve').click();
    await page.getByTestId('admin-data-request-confirm').click();
    await expect(page.getByText('The request was approved.')).toBeVisible();
});

test('the company sees the ZIP password and the download link', async ({
    page,
}) => {
    test.setTimeout(240_000);
    await signIn(page);
    await page.goto(APP + '/settings/privacy');
    const request = page
        .locator('[data-testid="data-request"][data-kind="export"]')
        .first();
    // The export job runs in the worker (the privacy tick queues it
    // within a minute).
    await expect(async () => {
        await page.reload();
        await expect(
            request.getByTestId('data-request-status'),
        ).toHaveAttribute('data-status', 'ready', { timeout: 2_000 });
    }).toPass({ timeout: 200_000, intervals: [5_000] });

    const download = request.getByTestId('data-request-download');
    await expect(download).toBeVisible();
    await expect(download).toHaveAttribute(
        'href',
        /^\/bff\/data-requests\/[0-9a-f-]{36}$/,
    );

    await request.getByTestId('data-request-show-password').click();
    const dialog = page.getByRole('dialog');
    // A wrong account password shows nothing.
    await dialog.getByLabel('Account password').fill('not-the-password');
    await dialog.getByTestId('data-request-reveal').click();
    await expect(dialog.getByText('The password is wrong.')).toBeVisible();
    await expect(dialog.getByTestId('data-request-password')).toHaveCount(0);
    await dialog.getByLabel('Account password').fill(USER.password);
    await dialog.getByTestId('data-request-reveal').click();
    await expect(dialog.getByTestId('data-request-password')).toHaveText(
        /\S{16,}/,
    );
});
