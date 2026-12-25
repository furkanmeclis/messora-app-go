import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { signInAdmin } from './platform';
import { homeHeading } from './regexp';

/**
 * Settings → WhatsApp / Meta → "Connect with Meta": Messora
 * as a Meta Tech Provider with Embedded Signup. Needs identity.spec.ts to
 * have run first (the user below reuses its password hash).
 *
 * Nothing reaches Facebook. The stack's Graph API is the fake Meta
 * (docker-compose.e2e.yml, `messora fake-meta`); the browser's Meta SDK is
 * replaced by a stand-in served for connect.facebook.net, whose popup is a
 * facebook.com frame that posts the WA_EMBEDDED_SIGNUP message exactly as
 * Meta's does. So the page's CSP, its origin check, the code exchange and
 * every server step run for real.
 *
 * The platform admin turns the switch on in the admin panel
 * (admin.<base> → Meta Tech Provider); `messora tech-provider` reads it
 * back and switches it off again at the end, so the other specs see the
 * method off.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const USER = { email: 'tess@example.com', password: 'Another-strong-pass-73' };
const PERMISSIONS = ['channels.read', 'channels.manage'];
const APP_ID = '1234'; // the fake Meta's app (FAKE_META_APP_ID)
const APP_SECRET = 'e2e-tech-provider-app-secret-0001';
const WABA = '410000000001';
const PHONE = '410000000011';
const TENANT = '00000000-0000-0000-0000-000000000001'; // the first workspace

function compose(args: string[], env: Record<string, string> = {}): string {
    return execFileSync('docker', ['compose', '-p', PROJECT, ...args], {
        cwd: '../..',
        encoding: 'utf8',
        env: { ...process.env, ...env },
    }).trim();
}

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
            'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

/** `messora tech-provider …` in the API container (owner credentials). */
function techProvider(...args: string[]): string {
    return compose(
        [
            'exec',
            '-T',
            '-e',
            `MESSORA_TP_APP_SECRET=${APP_SECRET}`,
            'messora-api',
            '/usr/local/bin/messora',
            'tech-provider',
            ...args,
        ],
        {},
    );
}

function verifyToken(): string {
    const m = techProvider('show').match(/Verify token:\s+([a-z2-7]{52})/);
    if (!m?.[1]) throw new Error('no verify token');
    return m[1];
}

/** The stand-in for Meta's SDK and its popup. */
async function fakeMeta(page: Page) {
    await page.route('https://connect.facebook.net/**', (route) =>
        route.fulfill({
            contentType: 'application/javascript',
            body: `
                window.FB = {
                    init(o) { window.__fbInit = o; },
                    login(cb, opts) {
                        window.__fbLogin = opts;
                        const f = document.createElement('iframe');
                        f.style.display = 'none';
                        f.src = 'https://www.facebook.com/e2e-embedded-signup';
                        f.onload = () => cb({ status: 'connected', authResponse: { code: 'e2e-es.${WABA}.${PHONE}' } });
                        document.body.appendChild(f);
                    },
                };
                setTimeout(() => window.fbAsyncInit && window.fbAsyncInit(), 0);
            `,
        }),
    );
    await page.route('https://www.facebook.com/e2e-embedded-signup', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><script>
                parent.postMessage(JSON.stringify({
                    type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', version: 4,
                    data: { phone_number_id: '${PHONE}', waba_id: '${WABA}', business_id: '410000000099' },
                }), '*');
            </script>`,
        }),
    );
}

async function signIn(page: Page) {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Tess') }),
    ).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(
        hash,
        'identity.spec.ts must run first (it creates ari@example.com)',
    ).toMatch(/^\$argon2id\$/);
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_tp', 'Tech Provider (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${USER.email}', 'Tess Provider', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
});

test.afterAll(() => {
    // The other specs expect the method off.
    techProvider('set', '-disable');
});

test('with the switch off the Tech Provider card stays disabled', async ({
    page,
    request,
}) => {
    techProvider('set', '-disable');
    await signIn(page);
    await page.goto('/settings/meta');
    await expect(page.getByTestId('method-tech-provider')).toBeDisabled();
    await expect(page.getByTestId('method-tech-provider')).toContainText(
        'Coming soon',
    );
    await expect(page.getByTestId('tech-provider-card')).toHaveCount(0);
    // The platform webhook does not exist while off.
    const off = await request.get(
        '/webhooks/meta/tp?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1',
    );
    expect(off.status()).toBe(404);
    // The CSP of other pages never allows Meta's SDK.
    const other = await request.get('/settings');
    expect(other.headers()['content-security-policy'] ?? '').not.toContain(
        'facebook',
    );
});

test('the platform admin sets the Tech Provider up and turns it on', async ({
    browser,
}) => {
    // Its own context: the platform session lives on the admin host.
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signInAdmin(page);

    // Platform settings → Meta Tech Provider (the settings' own navigation).
    await page.getByRole('link', { name: 'Platform settings' }).click();
    await page
        .getByTestId('settings-nav')
        .getByRole('link', { name: 'Meta Tech Provider' })
        .click();
    await expect(
        page.getByRole('heading', { name: 'Meta Tech Provider' }),
    ).toBeVisible();
    await expect(page.getByTestId('tp-enabled')).not.toBeChecked();
    const app = page
        .locator('form')
        .filter({ has: page.getByLabel('App ID', { exact: true }) });
    await app.getByLabel('App ID', { exact: true }).fill(APP_ID);
    await app.getByLabel('Embedded Signup configuration ID').fill('555000111');
    await app.getByLabel(/^App secret/).fill(APP_SECRET);
    await app.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Tech Provider settings saved.')).toBeVisible();
    await expect(page.getByTestId('tp-callback')).toHaveValue(/\/meta\/tp$/);
    await expect(page.getByTestId('tp-verify-token')).toHaveValue(
        /^[a-z2-7]{52}$/,
    );
    await page.getByTestId('tp-enabled').click();
    await expect(page.getByTestId('tp-enabled')).toBeChecked();
    // The test asks the fake Meta: the app and its webhook are set up.
    await page.getByTestId('tp-test').click();
    await expect(page.getByTestId('tp-checks')).toContainText(
        'Meta accepted the App ID and App secret.',
    );

    // Numbers that stay in the WhatsApp Business app: off, also after the
    // workspaces that may try them are chosen.
    const coexistence = page.getByTestId('tp-coexistence');
    const enabled = coexistence.getByTestId('tp-coexistence-enabled');
    await expect(enabled).not.toBeChecked();
    const ids = coexistence.locator('#tp-coexistence-ids');
    await expect(ids).toHaveValue('');
    await ids.fill(TENANT);
    await coexistence.getByRole('button', { name: 'Save' }).click();
    await expect
        .poll(() =>
            sql(
                `SELECT value->'coexistence_workspace_ids'->>0 FROM platform_settings WHERE key = 'tech_provider'`,
            ),
        )
        .toBe(TENANT);
    await page.reload();
    await expect(ids).toHaveValue(TENANT);
    await expect(enabled).not.toBeChecked();
    await ctx.close();
    expect(techProvider('show')).toContain(
        'Enabled:            true (ready: true)',
    );
});

test('Embedded Signup with the switch on connects the channel', async ({
    page,
    request,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const blocked: string[] = [];
    page.on('console', (m) => {
        if (/Content Security Policy/i.test(m.text())) blocked.push(m.text());
    });
    await fakeMeta(page);
    await signIn(page);
    const res = await page.goto('/settings/meta');
    // Only this page allows the SDK.
    const csp = res?.headers()['content-security-policy'] ?? '';
    expect(csp).toContain('https://connect.facebook.net');
    expect(csp).toContain('frame-src');

    await expect(page.getByTestId('method-tech-provider')).toBeEnabled();
    await page.getByTestId('method-tech-provider').click();
    const card = page.getByTestId('tech-provider-card');
    await expect(card).toBeVisible();
    // What happens to a number in the WhatsApp app is said beforehand; the
    // permissions and an own PIN are folded away.
    await expect(card.getByTestId('tp-number-note')).toBeVisible();
    await expect(card.getByTestId('tp-pin-own')).toBeHidden();
    await card.getByTestId('tp-more').locator('summary').click();
    await expect(card).toContainText('whatsapp_business_messaging');
    await card.getByTestId('tp-pin-own').click();
    await card.getByLabel('6-digit PIN').fill('246810');
    await card.getByTestId('tp-connect').click();

    await expect(page.getByTestId('tp-success')).toBeVisible({
        timeout: 30_000,
    });
    await expect(page.getByTestId('tp-success')).toContainText(
        'E2E İşletme is connected.',
    );
    // Connected: nothing asks to connect any more, the payment does.
    await expect(card.getByTestId('tp-connect')).toHaveCount(0);
    await expect(
        page.getByTestId('tp-payment-method').getByRole('link'),
    ).toHaveAttribute('href', 'https://business.facebook.com/wa/manage/home/');
    // The SDK got Messora's app and the Embedded Signup options.
    const init = await page.evaluate(
        () =>
            (window as unknown as { __fbInit: Record<string, unknown> })
                .__fbInit,
    );
    expect(init.appId).toBe(APP_ID);
    const login = await page.evaluate(
        () =>
            (window as unknown as { __fbLogin: Record<string, unknown> })
                .__fbLogin,
    );
    expect(login).toMatchObject({
        config_id: '555000111',
        response_type: 'code',
        override_default_response_type: true,
    });

    // The channel exists, routed to this workspace, with the method set.
    expect(
        sql(
            `SELECT connection_method || ':' || status FROM whatsapp_accounts WHERE waba_id = '${WABA}'`,
        ),
    ).toBe('tech_provider:active');
    expect(
        sql(`SELECT tenant_id FROM meta_routes WHERE waba_id = '${WABA}'`),
    ).toBe('00000000-0000-0000-0000-000000000001');
    await page.goto('/channels');
    await expect(page.getByText('E2E İşletme').first()).toBeVisible();

    // The platform webhook through the edge proxy: Meta's handshake with
    // the platform verify token, and an event signed with the app secret.
    const token = verifyToken();
    const hs = await request.get(
        `/webhooks/meta/tp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=7788`,
    );
    expect(hs.status()).toBe(200);
    expect(await hs.text()).toBe('7788');
    const body = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
            {
                id: WABA,
                changes: [
                    {
                        field: 'messages',
                        value: {
                            messaging_product: 'whatsapp',
                            metadata: {
                                display_phone_number: '15550000000',
                                phone_number_id: PHONE,
                            },
                            contacts: [
                                {
                                    wa_id: '905551230001',
                                    profile: { name: 'TP' },
                                },
                            ],
                            messages: [
                                {
                                    from: '905551230001',
                                    id: 'wamid.e2e-tp-1',
                                    timestamp: String(
                                        Math.floor(Date.now() / 1000),
                                    ),
                                    type: 'text',
                                    text: { body: 'merhaba tech provider' },
                                },
                            ],
                        },
                    },
                ],
            },
        ],
    });
    const sig =
        'sha256=' + createHmac('sha256', APP_SECRET).update(body).digest('hex');
    const wrong = await request.post('/webhooks/meta/tp', {
        data: body,
        headers: {
            'Content-Type': 'application/json',
            'X-Hub-Signature-256': 'sha256=00',
        },
    });
    expect(wrong.status()).toBe(401);
    const hook = await request.post('/webhooks/meta/tp', {
        data: body,
        headers: {
            'Content-Type': 'application/json',
            'X-Hub-Signature-256': sig,
        },
    });
    expect(hook.status()).toBe(200);
    await expect
        .poll(() =>
            sql(`SELECT count(*) FROM messages WHERE wamid = 'wamid.e2e-tp-1'`),
        )
        .toBe('1');

    // Disconnect: the route goes, the history stays.
    await page.goto('/settings/meta');
    await page.getByTestId('method-tech-provider').click();
    const accounts = page.getByTestId('tp-accounts');
    await accounts.getByRole('button', { name: 'Disconnect' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Disconnect' })
        .click();
    await expect(
        page.getByText("Disconnected from Messora's Meta app."),
    ).toBeVisible();
    expect(
        sql(`SELECT count(*) FROM meta_routes WHERE waba_id = '${WABA}'`),
    ).toBe('0');
    expect(
        sql(`SELECT status FROM whatsapp_accounts WHERE waba_id = '${WABA}'`),
    ).toBe('disabled');

    expect(errors, 'browser errors').toEqual([]);
    expect(blocked, 'CSP violations').toEqual([]);
});

test('the admin panel tracks the onboarding', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signInAdmin(page);
    // The page is in the sidebar while Tech Provider is on.
    await page.getByRole('link', { name: 'Tech Provider onboardings' }).click();
    await expect(
        page.getByRole('heading', { name: 'Tech Provider onboardings' }),
    ).toBeVisible();
    await expect(page.getByTestId('onboarding-stat-completed')).toContainText(
        /[1-9]/,
    );
    await page.getByTestId('chip-status-completed').click();
    await page.getByRole('searchbox').fill(WABA);
    const row = page.getByTestId('onboarding-row').filter({ hasText: WABA });
    await expect(row).toHaveCount(1);
    await expect(row.getByTestId('onboarding-status')).toHaveText('Completed');
    await row.getByRole('link').first().click();
    const steps = page.getByTestId('onboarding-timeline').locator('li');
    await expect(steps).toHaveCount(5);
    await expect(
        page
            .getByTestId('onboarding-timeline')
            .locator('li[data-state="done"]'),
    ).toHaveCount(5);
    // Finished onboardings offer no retry or abandon.
    await expect(page.getByTestId('onboarding-retry')).toHaveCount(0);
    await ctx.close();
});
