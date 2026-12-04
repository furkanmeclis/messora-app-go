import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, platformCode } from './platform';

/**
 * Sign in with Apple without Apple: the admin's card, the buttons, the
 * linked account, and the callback as Apple's site calls it, a cross-site
 * form post. The exchange itself is covered by the API's integration tests
 * with a fake issuer. With E2E_SHOTS every screen is kept in four sizes,
 * light and dark. Needs identity.spec.ts first.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const APP = PLATFORM.platformUrl;
const PASSWORD = 'Another-strong-pass-73'; // gitleaks:allow (ari's, identity.spec.ts)
const ADA = 'ada@example.com';
const RELAY = 'x7k2example@privaterelay.appleid.com';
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

async function shots(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    const before = page.viewportSize();
    for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        for (const [width, height] of [
            [1440, 900],
            [1280, 800],
            [820, 1180],
            [390, 844],
        ] as const) {
            await page.setViewportSize({ width, height });
            await page.waitForTimeout(300);
            await page.screenshot({
                path: join(SHOTS, `${name}-${width}-${colorScheme}.png`),
                fullPage: true,
            });
        }
    }
    await page.emulateMedia({ colorScheme: null });
    if (before) await page.setViewportSize(before);
}

/** Apple's site posting its answer to the callback, as a browser does it. */
async function appleAnswers(page: Page, fields: Record<string, string>) {
    const inputs = Object.entries(fields)
        .map(([k, v]) => `<input type="hidden" name="${k}" value="${v}">`)
        .join('');
    await page.route('https://appleid.apple.com/**', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: `<form method="post" action="${APP}/auth/oauth/callback/apple">${inputs}</form><script>document.forms[0].submit()</script>`,
        }),
    );
    await page.goto('https://appleid.apple.com/auth/authorize');
}

async function adminSignIn(page: Page) {
    await page.goto(PLATFORM.adminUrl + '/login');
    await page.getByLabel('E-mail').fill(PLATFORM.email);
    await page.getByLabel('Password', { exact: true }).fill(PLATFORM.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/login\/verify$/);
    await page.getByLabel('Digit 1 of 6').fill(await platformCode(page));
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await page.goto(PLATFORM.adminUrl + '/sign-in');
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    expect(
        sql(`SELECT count(*) FROM users WHERE email = 'ari@example.com'`),
        'identity.spec.ts must run first',
    ).toBe('1');
    sql(`
        INSERT INTO tenants (slug, name, plan_key) VALUES ('apple-e2e', 'Apple E2E', 'growth')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT '${ADA}', 'Ada Apple', password_hash, now() FROM users WHERE email = 'ari@example.com'
        ON CONFLICT (email) DO NOTHING;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE t.slug = 'apple-e2e' AND u.email = '${ADA}' AND r.key = 'owner'
        ON CONFLICT DO NOTHING;
        INSERT INTO user_identities (user_id, provider, subject, email, private_email)
        SELECT id, 'apple', '000000.e2e', '${RELAY}', true FROM users WHERE email = '${ADA}'
        ON CONFLICT DO NOTHING;`);
});

test('the platform admin sets Apple up', async ({ page }) => {
    await adminSignIn(page);
    const card = page.getByTestId('provider-apple');
    await expect(card.getByText('Private key not set')).toBeVisible();
    await card.getByLabel('Services ID').fill('com.example.web');
    await card.getByLabel('Team ID').fill('ABCDE12345');
    await card.getByLabel('Key ID').fill('KEYID12345');
    await card.getByLabel('iOS bundle ID').fill('com.example.app');
    await card.getByRole('switch').click();
    // A key is needed to turn it on, and it has to be one.
    await card.getByLabel('Private key (.p8)').fill('not a key');
    await card.getByRole('button', { name: 'Save' }).click();
    await expect(
        page.getByText('This is not an Apple private key.').first(),
    ).toBeVisible();
    const { privateKey } = generateKeyPairSync('ec', {
        namedCurve: 'P-256',
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    await card.getByLabel('Private key (.p8)').fill(privateKey);
    await card.getByRole('button', { name: 'Save' }).click();
    await expect(card.getByText(/Private key saved/)).toBeVisible();
    await expect(card.getByLabel('Private key (.p8)')).toHaveValue('');
    await expect(
        card.getByRole('button', { name: 'Test the key' }),
    ).toBeVisible();
    await expect(
        card.locator('input[value$="/auth/oauth/callback/apple"]'),
    ).toBeVisible();
    await shots(page, 'admin-sign-in-methods');
});

test('the button, and the answer Apple posts from its site', async ({
    page,
}) => {
    await page.goto(APP + '/signup');
    await expect(page.getByText('Sign up with Apple')).toBeVisible();
    await shots(page, 'signup');
    await page.goto(APP + '/login');
    await expect(
        page.getByRole('link', { name: 'Continue with Apple' }),
    ).toHaveAttribute('href', /^\/auth\/oauth\/apple\/start\?/);
    await shots(page, 'login');

    await appleAnswers(page, {
        error: 'user_cancelled_authorize',
        state: 'mso_unknown',
    });
    await expect(page).toHaveURL(APP + '/login?oauth_error=denied');
    await page.unroute('https://appleid.apple.com/**');

    // Nobody can finish a sign-in that did not start here.
    await appleAnswers(page, {
        code: 'stolen',
        state: 'mso_0123456789abcdef0123456789abcdef',
    });
    await expect(page).toHaveURL(
        APP + '/login?oauth_error=OAUTH_STATE_INVALID',
    );
    await page.goto(APP + '/login?oauth_error=OAUTH_RELAY_NO_ACCOUNT');
    await expect(
        page.getByText(/Apple hides your e-mail address/),
    ).toBeVisible();
    await shots(page, 'login-hidden-address');
    // The other providers do not post.
    expect(
        (await page.request.post(APP + '/auth/oauth/callback/google')).status(),
    ).toBe(405);
});

test('a linked Apple account with a hidden address', async ({ page }) => {
    await page.goto(APP + '/login');
    await page.getByLabel('E-mail').fill(ADA);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto(APP + '/account/security');
    await expect(page.getByText(RELAY)).toBeVisible();
    await expect(page.getByText(/Apple hides your address/)).toBeVisible();
    await shots(page, 'account-security');
});

test('the platform admin removes Apple again', async ({ page }) => {
    await adminSignIn(page);
    const card = page.getByTestId('provider-apple');
    await card.getByRole('button', { name: 'Remove key' }).click();
    await expect(card.getByText('Private key not set')).toBeVisible();
    await page.goto(APP + '/login');
    await expect(page.getByText('Continue with Apple')).toHaveCount(0);
});
