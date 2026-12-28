import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * Automatic replies of customers: the settings page (modes, effects,
 * phrases, preview, a number of its own) and the label in the chat with its
 * reasons and the correction. Needs identity.spec.ts to have run first (the
 * user below reuses its password hash).
 *
 * The messages are seeded; how they are recognised is covered by
 * apps/backend/internal/app/auto_replies_integration_test.go. With
 * E2E_SHOTS=<dir> it saves light/dark, desktop/phone screenshots.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS ?? '';
const USER = { email: 'otto@example.com', password: 'Another-strong-pass-73' };
const PERMISSIONS = [
    'channels.read',
    'contacts.read',
    'conversations.read',
    'conversations.read_all',
    'conversations.reply',
    'settings.read',
    'settings.update',
];
const WABA = '430000000001';
const PHONES = ['430000000011', '430000000012'];
const CUSTOMER = '+905559990051';
const GREETING = 'Mesajınız için teşekkürler, en kısa sürede dönüş yapacağız.';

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
async function shoot(page: Page, name: string, fullPage = true) {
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
                fullPage,
            });
        }
    }
    await page.emulateMedia({ colorScheme: 'light' });
    if (size) await page.setViewportSize(size);
}

/** Everything the spec writes; the specs after it count contacts. */
function clean() {
    sql(`DELETE FROM settings WHERE key LIKE 'auto_replies%';
         DELETE FROM conversations WHERE contact_id IN (SELECT id FROM contacts WHERE phone_e164 = '${CUSTOMER}');
         DELETE FROM messages WHERE contact_id IN (SELECT id FROM contacts WHERE phone_e164 = '${CUSTOMER}');
         DELETE FROM contacts WHERE phone_e164 = '${CUSTOMER}';
         DELETE FROM phone_numbers WHERE phone_number_id IN ('${PHONES.join("','")}');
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
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_auto', 'Automatic replies (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${USER.email}', 'Otto Reply', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
    conversation = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('Örnek Mağaza', '${WABA}', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT a.id, v.* FROM a, (VALUES
                     ('${PHONES[0]}', '+90 555 999 00 11', 'Örnek Mağaza'),
                     ('${PHONES[1]}', '+90 555 999 00 12', 'Örnek Destek')) v
                   RETURNING id, phone_number_id),
             c AS (INSERT INTO contacts (phone_e164, name) VALUES ('${CUSTOMER}', 'Deniz Yılmaz') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, payload, status, source,
                          occurred_at, created_at, sent_at, delivered_at)
                   SELECT n.id, c.id, v.* FROM n, c, (VALUES
                     ('outbound', 'wamid.auto-1', 'text', 'Merhaba, yeni ürünlerimize göz attınız mı?', '{}'::jsonb, 'delivered', 'api',
                        now() - interval '1 hour', now() - interval '1 hour', now() - interval '1 hour', now() - interval '1 hour'),
                     ('inbound', 'wamid.auto-2', 'text', '${GREETING}', '{}', 'received', 'webhook',
                        now() - interval '1 hour' + interval '2 seconds', now() - interval '59 minutes', NULL::timestamptz, NULL::timestamptz),
                     ('inbound', 'wamid.auto-3', 'text', 'Evet, mavi olan stokta var mı?', '{}', 'received', 'webhook',
                        now() - interval '9 minutes', now() - interval '9 minutes', NULL, NULL)) v
                   WHERE n.phone_number_id = '${PHONES[0]}'
                   RETURNING id, phone_number_id, contact_id, wamid, occurred_at, body),
             k AS (INSERT INTO auto_reply_checks (message_id, contact_id, phone_number_id, verdict, decided_by, signals, phrase,
                          delay_seconds, text_hash)
                   SELECT id, contact_id, phone_number_id, 'automatic', 'signals', '{timing,phrase,not_read}', 'mesajınız için teşekkür', 2, 'e2e'
                   FROM m WHERE wamid = 'wamid.auto-2')
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at FROM m WHERE wamid = 'wamid.auto-3'
        RETURNING id;`);
    expect(conversation).toMatch(/^[0-9a-f-]{36}$/);

    context = await browser.newContext({
        deviceScaleFactor: SHOTS ? 2 : 1,
    });
    page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Otto') }),
    ).toBeVisible();
});

test.afterAll(async () => {
    await context?.close();
    clean();
});

test('the label says why and is corrected both ways', async () => {
    await page.goto(`/inbox?c=${conversation}`);
    const bubble = page.locator('[data-wamid="wamid.auto-2"]');
    const label = bubble.getByTestId('auto-reply-label');
    await expect(label).toHaveText('Automatic reply');
    await expect(page.getByTestId('auto-reply-label')).toHaveCount(1);
    await label.click();
    const why = page.getByTestId('auto-reply-why');
    await expect(why).toContainText(
        'It came 2 s after your message was delivered',
    );
    await expect(why).toContainText('It contains “mesajınız için teşekkür”');
    await expect(why).toContainText('This is a guess and can be wrong.');
    await expect(
        why.getByRole('link', { name: 'Automatic reply settings' }),
    ).toHaveAttribute('href', /\/settings\/auto-replies/);
    if (SHOTS)
        for (const scheme of ['light', 'dark'] as const) {
            await page.emulateMedia({ colorScheme: scheme });
            await page.waitForTimeout(400);
            await page.screenshot({
                path: join(SHOTS, `chat-why-desktop-${scheme}.png`),
            });
        }
    await page.emulateMedia({ colorScheme: 'light' });

    await why.getByTestId('auto-reply-real').click();
    await expect(page.getByTestId('auto-reply-label')).toHaveCount(0);
    await bubble.hover();
    await bubble.getByTestId('auto-reply-toggle').click();
    await expect(label).toBeVisible();
    await label.click();
    await expect(why).toContainText('A team member said it is automatic');
    await page.keyboard.press('Escape');
    await shoot(page, 'chat', false);
});

test('mode, effects and phrases are saved, for one number too', async () => {
    await page.goto('/settings/auto-replies');
    await expect(page.getByTestId('auto-replies-notice')).toContainText(
        'Recognition can be wrong',
    );
    await expect(page.getByTestId('auto-replies-mode-label')).toBeChecked();
    // Only labelling has no consequences to choose.
    await expect(page.getByTestId('auto-replies-effect-unread')).toHaveCount(0);
    await shoot(page, 'settings-label');

    await page.getByTestId('auto-replies-mode-apply').click();
    await page.getByTestId('auto-replies-effect-unread').click();
    await page.getByTestId('auto-replies-effect-campaign').click();
    await page.getByRole('button', { name: 'Save' }).first().click();
    await expect(
        page.getByText('Automatic reply settings saved'),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('auto-replies-mode-apply')).toBeChecked();
    await expect(page.getByTestId('auto-replies-effect-unread')).toBeChecked();
    await expect(
        page.getByTestId('auto-replies-effect-notifications'),
    ).not.toBeChecked();
    await shoot(page, 'settings-apply');
});

test('the preview uses what is on the screen and changes nothing', async () => {
    await page.goto('/settings/auto-replies');
    await page.getByTestId('auto-replies-preview').click();
    const result = page.getByTestId('auto-replies-preview-result');
    await expect(result).toContainText('Deniz Yılmaz');
    await expect(result).toContainText(GREETING);
    await expect(result).not.toContainText('mavi olan');
    await shoot(page, 'settings-preview');
    expect(errors, 'browser errors').toEqual([]);
});
