import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';
import { homeHeading } from './regexp';

/**
 * A number that stays in the WhatsApp Business app (coexistence): the
 * channel page with the transfer from the phone, the inbox with messages
 * written there, and the warning before the platform admin abandons an
 * onboarding whose contacts and chats are on their way. Needs
 * identity.spec.ts to have run first (the user below reuses its password
 * hash).
 *
 * The rows are seeded as the onboarding and the import write them; how Meta
 * fills them is covered by apps/backend/internal/app/coexistence_*_test.go.
 * With E2E_SHOTS=<dir> it saves light/dark, desktop/phone screenshots.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS ?? '';
const USER = { email: 'cora@example.com', password: 'Another-strong-pass-73' };
const PERMISSIONS = [
    'channels.read',
    'contacts.read',
    'conversations.read',
    'conversations.read_all',
];
const WABA = '420000000001';
const PHONE = '420000000011';
const OPEN_WABA = '420000000002';
const CUSTOMER = '+905559990042';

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

/** The same screen at desktop and phone width, light and dark. */
async function shoot(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    const size = page.viewportSize();
    for (const [device, width, height] of [
        ['desktop', 1440, 1000],
        ['phone', 390, 844],
    ] as const) {
        await page.setViewportSize({ width, height });
        for (const scheme of ['light', 'dark'] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            await page.waitForTimeout(400);
            await page.screenshot({
                path: join(SHOTS, `${name}-${device}-${scheme}.png`),
                fullPage: true,
            });
        }
    }
    await page.emulateMedia({ colorScheme: 'light' });
    if (size) await page.setViewportSize(size);
}

const history = (set: string) =>
    sql(`INSERT INTO coexistence_imports (phone_number_id) VALUES ('${PHONE}') ON CONFLICT DO NOTHING;
         UPDATE coexistence_imports SET ${set} WHERE phone_number_id = '${PHONE}';`);

/** Everything the spec writes; the specs after it count contacts. */
function clean() {
    sql(`DELETE FROM conversations WHERE contact_id IN (SELECT id FROM contacts WHERE phone_e164 = '${CUSTOMER}');
         DELETE FROM messages WHERE contact_id IN (SELECT id FROM contacts WHERE phone_e164 = '${CUSTOMER}');
         DELETE FROM contacts WHERE phone_e164 = '${CUSTOMER}';
         DELETE FROM coexistence_imports WHERE phone_number_id = '${PHONE}';
         DELETE FROM meta_onboardings WHERE waba_id IN ('${WABA}', '${OPEN_WABA}');
         DELETE FROM phone_numbers WHERE phone_number_id = '${PHONE}';
         DELETE FROM whatsapp_accounts WHERE waba_id = '${WABA}';`);
}

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let conversation = '';
const errors: string[] = [];

test.beforeAll(async ({ browser }) => {
    clean();
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_coex', 'Coexistence (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${USER.email}', 'Cora Phone', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
    conversation = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('Kuaför', '${WABA}', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name, coexistence, throughput_cap_mps)
                   SELECT id, '${PHONE}', '+90 555 999 00 10', 'Kuaför Ayşe', true, 20 FROM a RETURNING id),
             o AS (INSERT INTO meta_onboardings (waba_id, phone_number_id, status, step, pin_enc, coexistence, kvkk_confirmed_at,
                          contacts_sync_requested_at, history_sync_requested_at, completed_at)
                   VALUES ('${WABA}', '${PHONE}', 'completed', 'done', '\\x00', true, now(), now(), now(), now())),
             c AS (INSERT INTO contacts (phone_e164, name, address_book_name)
                   VALUES ('${CUSTOMER}', 'Deniz Yılmaz', 'Deniz fön') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, payload, status, source, sent_by,
                          occurred_at, created_at, edited_at, revoked_at)
                   SELECT n.id, c.id, v.* FROM n, c, (VALUES
                     ('inbound', 'wamid.coex-1', 'text', 'Yarın yeriniz var mı?', '{}'::jsonb, 'received', 'history', NULL,
                        now() - interval '3 days', now() - interval '3 days', NULL::timestamptz, NULL::timestamptz),
                     ('inbound', 'wamid.coex-2', 'media_placeholder', '', '{}', 'received', 'history', NULL,
                        now() - interval '3 days', now() - interval '3 days', NULL, NULL),
                     ('outbound', 'wamid.coex-3', 'text', 'Saat üçte bekleriz', '{}', 'read', 'history', 'phone',
                        now() - interval '2 days', now() - interval '2 days', NULL, NULL),
                     ('inbound', 'wamid.coex-4', 'text', 'Teşekkürler', '{}', 'received', 'webhook', NULL,
                        now() - interval '9 minutes', now() - interval '9 minutes', NULL, NULL),
                     ('outbound', 'wamid.coex-5', 'text', 'Görüşürüz, saat dörtte', '{}', 'delivered', 'phone', 'phone',
                        now() - interval '8 minutes', now() - interval '8 minutes', now(), NULL),
                     ('outbound', 'wamid.coex-6', 'revoked', '', '{}', 'sent', 'phone', 'phone',
                        now() - interval '7 minutes', now() - interval '7 minutes', NULL, now())) v
                   RETURNING id, phone_number_id, contact_id, wamid, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at FROM m WHERE wamid = 'wamid.coex-6'
        RETURNING id;`);
    expect(conversation).toMatch(/^[0-9a-f-]{36}$/);

    context = await browser.newContext();
    page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Cora') }),
    ).toBeVisible();
});

test.afterAll(async () => {
    await context?.close();
    clean();
});

test('the channel page follows the transfer from the phone', async () => {
    history(
        `history = 'running', progress = 40, messages = 1240, contacts = 86`,
    );
    await page.goto('/channels');
    const card = page.getByTestId('phone-app');
    await expect(card).toContainText('+90 555 999 00 10');
    await expect(card).toContainText('Also on the phone');
    await expect(card).toContainText('At most 20 messages per second');
    await expect(card.getByTestId('phone-app-contacts')).toContainText(
        'contacts that arrive show under Contacts',
    );
    const state = card.getByTestId('phone-app-history');
    await expect(state).toContainText('coming in, 40%');
    await expect(card.getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '40',
    );
    await expect(card.getByRole('progressbar')).toHaveAttribute(
        'aria-valuetext',
        'coming in, 40%',
    );
    await expect(card).toContainText('1,240 messages and 86 new contacts');
    await card.getByRole('button', { name: /Good to know/ }).click();
    await expect(card.getByTestId('phone-app-help')).toContainText(
        'Settings → Account → Business Platform',
    );
    await shoot(page, 'channel-running');

    // The page follows by itself, and stops asking once it is done.
    history(`progress = 70`);
    await expect(state).toContainText('coming in, 70%');
    history(`history = 'done', progress = 100, finished_at = now()`);
    await expect(state).toContainText('transferred');
    await expect(card.getByRole('progressbar')).toHaveCount(0);
    let asked = 0;
    page.on('request', (r) => {
        if (r.headers()['rsc']) asked += 1;
    });
    await page.waitForTimeout(7_000);
    expect(asked, 'refreshes after the end').toBe(0);

    history(`history = 'declined', progress = 0, messages = 0, contacts = 0`);
    await page.reload();
    await expect(state).toContainText('not shared on the phone');
    await expect(card).toContainText(
        'disconnect in the app on the phone and connect the number again',
    );
    await shoot(page, 'channel-declined');

    // Requested, and the day passed without a part of it.
    history(`history = NULL, finished_at = NULL`);
    const until = (v: string) =>
        sql(
            `UPDATE meta_onboardings SET sync_until = now() + interval '${v}' WHERE waba_id = '${WABA}'`,
        );
    until('1 hour');
    await page.reload();
    await expect(state).toContainText('waiting for Meta to send it');
    until('-1 hour');
    await page.reload();
    await expect(state).toContainText('nothing arrived from the phone');
    await shoot(page, 'channel-nothing');
});

test('the inbox marks messages from the phone and where the past ends', async () => {
    await page.goto(`/inbox?c=${conversation}`);
    await expect(page.getByTestId('thread-title')).toHaveText('Deniz Yılmaz');
    await expect(
        page.getByTestId('conversation-item').filter({ hasText: 'Deniz' }),
    ).toContainText('This message was deleted');
    const bubble = (wamid: string) => page.locator(`[data-wamid="${wamid}"]`);
    await expect(bubble('wamid.coex-5').getByTestId('from-phone')).toHaveText(
        'Sent from the phone',
    );
    await expect(
        bubble('wamid.coex-5').getByTestId('message-edited'),
    ).toBeVisible();
    await expect(bubble('wamid.coex-6')).toContainText(
        'This message was deleted',
    );
    await expect(bubble('wamid.coex-2')).toContainText(
        'Open this message in WhatsApp on the phone',
    );
    // Not the deleted one; the imported ones end with one line.
    await expect(page.getByTestId('from-phone')).toHaveCount(1);
    const end = page.getByTestId('import-end');
    await expect(end).toHaveCount(1);
    expect(
        await end.evaluate(
            (e) =>
                (e.previousElementSibling as HTMLElement | null)?.dataset.wamid,
        ),
    ).toBe('wamid.coex-3');
    await shoot(page, 'inbox');
});

test('the contact shows the name in the phone’s address book', async () => {
    const id = sql(`SELECT id FROM contacts WHERE phone_e164 = '${CUSTOMER}'`);
    await page.goto(`/contacts/${id}`);
    await expect(
        page.getByText('In the phone’s address book: Deniz fön'),
    ).toBeVisible();
    expect(errors, 'browser errors').toEqual([]);
});

test('abandoning an onboarding says what is lost', async ({ browser }) => {
    const id = sql(`
        INSERT INTO meta_onboardings (waba_id, phone_number_id, status, step, error_code, error_message, pin_enc, coexistence,
               kvkk_confirmed_at, contacts_sync_requested_at, history_sync_requested_at)
        VALUES ('${OPEN_WABA}', '420000000012', 'failed', 'finish', 'finish_failed', 'Meta did not answer', '\\x00', true, now(), now(), now())
        RETURNING id;`);
    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await signInAdmin(admin);
    await admin.goto(`${PLATFORM.adminUrl}/onboardings/${id}`);
    const lost =
        /what is on its way is lost and cannot be requested again for this number/;
    await expect(
        admin.getByText('The 6 steps of the Embedded Signup'),
    ).toBeVisible();
    await expect(admin.getByTestId('onboarding-loses-data')).toContainText(
        lost,
    );
    await admin.getByTestId('onboarding-abandon').click();
    const dialog = admin.getByRole('alertdialog');
    await expect(dialog).toContainText(lost);
    await shoot(admin, 'admin-abandon');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(sql(`SELECT status FROM meta_onboardings WHERE id = '${id}'`)).toBe(
        'failed',
    );

    // Nothing was requested from the phone: no warning. The dialog asks the
    // server, so the open page need not be loaded again.
    sql(
        `UPDATE meta_onboardings SET contacts_sync_requested_at = NULL, history_sync_requested_at = NULL WHERE id = '${id}'`,
    );
    await admin.getByTestId('onboarding-abandon').click();
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toContainText(lost);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await admin.reload();
    await expect(admin.getByTestId('onboarding-loses-data')).toHaveCount(0);
    await ctx.close();
});
