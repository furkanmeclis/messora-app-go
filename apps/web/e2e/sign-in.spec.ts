import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin, waitForMail } from './platform';

/**
 * The e-mail code on a new device (docs/SIGN_IN.md): the platform admin
 * turns it on, a person without two-factor authentication gets a code in a
 * fresh browser, none on the same browser afterwards, and one again once the
 * device is forgotten. The passkey offer after a password sign-in uses
 * Chromium's virtual authenticator. The switch goes off again at the end, for
 * the other specs. Screenshots go to E2E_SHOTS (default test-results/sign-in).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const APP = PLATFORM.platformUrl;
const PASSWORD = 'Another-strong-pass-73'; // gitleaks:allow (ari's, identity.spec.ts)
const RUN = Date.now().toString(36);
const NIA = `nia+${RUN}@example.com`;
const SHOTS = process.env.E2E_SHOTS ?? join('test-results', 'sign-in');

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
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

async function password(page: Page) {
    await page.goto(APP + '/login');
    await page.getByLabel('E-mail').fill(NIA);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

const digit = (page: Page, n: number) =>
    page.getByLabel(`Digit ${n} of 6`, { exact: true });

async function mailedCode(): Promise<string> {
    const text = await waitForMail(NIA, /code/i);
    const code = /^\s*(\d{6})\s*$/m.exec(text)?.[1];
    expect(code, 'the code in the e-mail').toBeTruthy();
    return code!;
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    sql(`
        INSERT INTO tenants (slug, name, plan_key) VALUES ('sign-in-e2e', 'Sign-in E2E', 'growth')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${NIA}', 'Nia New', password_hash, now() FROM users WHERE email = 'ari@example.com';
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = 'sign-in-e2e' AND u.email = '${NIA}' AND r.key = 'agent';`);
});

async function setEmailCode(page: Page, on: boolean) {
    await page.goto(PLATFORM.adminUrl + '/sign-in');
    const toggle = page.getByRole('switch', {
        name: 'E-mail code on new devices',
    });
    if ((await toggle.getAttribute('aria-checked')) !== String(on))
        await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', String(on));
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-checked', String(on));
}

test('a code on a new device, none on a recognised one', async ({
    browser,
}) => {
    const admin = await browser.newContext();
    const adminPage = await admin.newPage();
    await signInAdmin(adminPage);
    await setEmailCode(adminPage, true);
    await shot(adminPage, '01-admin-switches');
    // Passkeys in the app need the app's identifiers on the server first.
    await expect(
        adminPage.getByRole('switch', { name: 'Passkeys in the mobile app' }),
    ).toBeDisabled();

    const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
    });
    const page = await ctx.newPage();
    try {
        await page.goto(APP + '/login');
        // The passkey comes first, the password after it.
        const passkey = await page
            .getByRole('button', { name: 'Use a passkey' })
            .boundingBox();
        const email = await page.getByLabel('E-mail').boundingBox();
        expect(passkey!.y).toBeLessThan(email!.y);
        await shot(page, '02-login-phone');

        await password(page);
        await expect(
            page.getByRole('heading', { name: 'Check your e-mail' }),
        ).toBeVisible();
        await expect(page.getByText(`to ${NIA}`)).toBeVisible();
        await expect(digit(page, 1)).toBeFocused();
        await expect(digit(page, 1)).toHaveAttribute(
            'autocomplete',
            'one-time-code',
        );
        await expect(
            page.getByRole('button', { name: /Send again in \d+ s/ }),
        ).toBeDisabled();
        await shot(page, '03-code-phone');

        const code = await mailedCode();
        const wrong = code === '123456' ? '654321' : '123456';
        await digit(page, 1).fill(wrong);
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page.getByText('The code is incorrect.')).toBeVisible();
        await shot(page, '04-code-wrong-phone');

        // Pasted as one text, with a space in it.
        await digit(page, 1).focus();
        await page.evaluate(
            (text) => {
                const data = new DataTransfer();
                data.setData('text/plain', text);
                document.activeElement!.dispatchEvent(
                    new ClipboardEvent('paste', {
                        clipboardData: data,
                        bubbles: true,
                        cancelable: true,
                    }),
                );
            },
            `${code.slice(0, 3)} ${code.slice(3)}`,
        );
        await expect(digit(page, 6)).toHaveValue(code[5]!);
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page).not.toHaveURL(/\/login/);

        // This browser is recognised now: the password is enough.
        await page.goto(APP + '/logout');
        await password(page);
        await expect(page).not.toHaveURL(/\/login/);

        await page.goto(APP + '/account/security');
        const list = page.getByTestId('recognized-devices');
        await expect(list.getByText('This device')).toBeVisible();
        await shot(page, '05-recognised-phone');
        await list.getByRole('button', { name: /^Forget/ }).click();
        await expect(list).toHaveCount(0);

        await page.goto(APP + '/logout');
        await password(page);
        await expect(page).toHaveURL(/\/login\/code/);
        // Another way back to the sign-in page.
        await page.getByRole('link', { name: 'Sign in another way' }).click();
        await expect(page).toHaveURL(/\/login$/);
    } finally {
        await setEmailCode(adminPage, false);
        await ctx.close();
        await admin.close();
    }
});

test('a passkey is offered once after a sign-in with a password', async ({
    browser,
}) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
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
    const offer = page.getByTestId('passkey-offer');

    // Off again: a new browser signs in with the password alone.
    await password(page);
    await expect(offer).toBeVisible();
    await shot(page, '06-passkey-offer');
    await offer.getByRole('button', { name: 'Not now' }).last().click();
    await expect(offer).toHaveCount(0);

    // Declined once: not asked again in this browser.
    await page.goto(APP + '/logout');
    await password(page);
    await expect(page).not.toHaveURL(/\/login/);
    await page.waitForLoadState('networkidle');
    await expect(offer).toHaveCount(0);

    // Accepted: the passkey is there.
    await page.evaluate(() => localStorage.clear());
    await page.goto(APP + '/logout');
    await password(page);
    await offer.getByRole('button', { name: 'Add a passkey' }).click();
    await expect(page.getByText('Passkey added.')).toBeVisible();
    await expect(offer).toHaveCount(0);
    const { credentials } = await cdp.send('WebAuthn.getCredentials', {
        authenticatorId,
    });
    expect(credentials).toHaveLength(1);
    await ctx.close();
});
