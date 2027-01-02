import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { PLATFORM, platformCode, signInAdmin } from './platform';

/**
 * Passkeys with Chromium's virtual authenticator (CDP
 * WebAuthn.addVirtualAuthenticator: a platform authenticator with resident
 * keys and user verification). A person adds a passkey under Account →
 * Security on the shared app host and signs in with it, no password and no
 * code; the platform admin does the same on the admin host. The GitHub /
 * Google settings page of the admin panel is shown with both providers
 * off. With E2E_SHOTS=<dir> it saves screenshots. Needs
 * identity.spec.ts first (a password hash to reuse, the admin's TOTP).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const APP = PLATFORM.platformUrl;
const PASSWORD = 'Another-strong-pass-73'; // gitleaks:allow (ari's, identity.spec.ts)
const PIA = 'pia@example.com';
const SHOTS = process.env.E2E_SHOTS;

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

async function shot(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

/** A virtual platform authenticator for the context's pages. */
async function authenticator(ctx: BrowserContext, page: Page) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    const { authenticatorId } = await cdp.send(
        'WebAuthn.addVirtualAuthenticator',
        {
            options: {
                protocol: 'ctap2',
                transport: 'internal',
                hasResidentKey: true,
                hasUserVerification: true,
                isUserVerified: true,
                automaticPresenceSimulation: true,
            },
        },
    );
    return async () =>
        (await cdp.send('WebAuthn.getCredentials', { authenticatorId }))
            .credentials;
}

/**
 * Signs in with the passkey from the sign-in page: the "Use a passkey"
 * button, unless the e-mail field's autofill (conditional mediation, which
 * the virtual authenticator answers by itself) already did while the page
 * settled. Either way it is the passkey alone, no password and no code.
 */
async function passkeySignIn(page: Page) {
    await page
        .getByRole('button', { name: 'Use a passkey' })
        .click({ timeout: 10_000 })
        .catch((err: unknown) => {
            if (/\/login/.test(new URL(page.url()).pathname)) throw err;
        });
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    sql(`
        INSERT INTO tenants (slug, name, plan_key) VALUES ('passkey-e2e', 'Passkey E2E', 'growth')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${PIA}', 'Pia Passkey', password_hash, now() FROM users WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO NOTHING;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = 'passkey-e2e' AND u.email = '${PIA}' AND r.key = 'owner'
        ON CONFLICT DO NOTHING;`);
});

test('a person adds a passkey and signs in with it', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const credentials = await authenticator(ctx, page);

    await page.goto(APP + '/login');
    await expect(
        page.getByRole('button', { name: 'Use a passkey' }),
    ).toBeVisible();
    await expect(page.getByLabel('E-mail')).toHaveAttribute(
        'autocomplete',
        'username webauthn',
    );
    // Both providers are off by default: no GitHub / Google buttons.
    await expect(page.getByText('Continue with GitHub')).toHaveCount(0);
    await shot(page, '01-login-passkey-button');

    await page.getByLabel('E-mail').fill(PIA);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).not.toHaveURL(/\/login/);

    await page.goto(APP + '/account/security');
    const card = page.locator('#passkeys');
    await expect(card.getByText('No passkeys yet.')).toBeVisible();
    await card.getByRole('button', { name: 'Add a passkey' }).click();
    await card.getByLabel('Device name').fill('E2E laptop');
    await card.getByRole('button', { name: 'Save' }).click();
    // Adding a passkey needs a fresh confirmation.
    const dialog = page.getByRole('dialog');
    await Promise.race([
        dialog.waitFor(),
        card.getByText('E2E laptop').waitFor(),
    ]);
    if (await dialog.isVisible()) {
        await dialog.getByLabel('Password').fill(PASSWORD);
        await dialog.getByRole('button', { name: 'Confirm' }).click();
    }
    await expect(card.getByText('E2E laptop')).toBeVisible();
    await expect(card.getByText('Not used yet')).toBeVisible();
    expect(await credentials()).toHaveLength(1);
    await shot(page, '02-account-security-passkeys');

    // Signed out: the passkey alone signs in (usernameless, no TOTP).
    await ctx.clearCookies();
    await page.goto(APP + '/login');
    await passkeySignIn(page);
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto(APP + '/account/security');
    await expect(card.getByText(/Last used/)).toBeVisible();
    await shot(page, '03-signed-in-with-passkey');
    await ctx.close();
});

test('the platform admin adds a passkey after TOTP and signs in with it', async ({
    browser,
}) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await authenticator(ctx, page);

    // Two codes, each works once: the sign-in and the step-up below.
    const account = await signInAdmin(page, { codes: 2 });

    await page.goto(PLATFORM.adminUrl + '/sign-in');
    await expect(page.getByTestId('provider-github')).toBeVisible();
    await expect(page.getByTestId('provider-google')).toBeVisible();
    await shot(page, '04-admin-sign-in-methods');

    await page.goto(PLATFORM.adminUrl + '/account');
    const card = page.locator('#passkeys');
    await card.getByRole('button', { name: 'Add a passkey' }).click();
    // The name first, the code last.
    const dialog = page.getByTestId('passkey-add-dialog');
    await dialog.getByLabel('Device name').fill('Admin key');
    await page.getByTestId('passkey-add-dialog-next').click();
    await dialog
        .getByLabel('Code from your authenticator app')
        .fill(await platformCode(page, account));
    await page.getByTestId('passkey-add-dialog-confirm').click();
    await expect(page.getByTestId('passkey-add-dialog-done')).toContainText(
        'Admin key',
    );
    await page.keyboard.press('Escape');
    await expect(card.getByText('Admin key')).toBeVisible();
    await shot(page, '05-admin-passkeys');

    // A successful sign-in never shows the failure message on the way in.
    // Watched from before the page loads: the e-mail field's autofill may
    // sign in, and leave the page, as soon as it is there.
    const failures: string[] = [];
    await page.exposeFunction('passkeyFailure', (text: string) => {
        failures.push(text);
    });
    await page.addInitScript(() => {
        const report = (
            window as unknown as { passkeyFailure: (t: string) => void }
        ).passkeyFailure;
        new MutationObserver(() => {
            const m = /could not be verified/.exec(
                document.body?.innerText ?? '',
            );
            if (m) report(m[0]);
        }).observe(document, { childList: true, subtree: true });
    });

    await ctx.clearCookies();
    await page.goto(PLATFORM.adminUrl + '/login');
    await shot(page, '06-admin-login-passkey');
    await passkeySignIn(page);
    await expect(page.getByTestId('admin-breadcrumbs')).toBeVisible();
    expect(failures).toEqual([]);
    await ctx.close();
});
