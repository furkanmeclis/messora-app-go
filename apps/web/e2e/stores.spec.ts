import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { dropFakePlatformAI, useFakePlatformAI } from './platform-ai';
import { totp } from './totp';

/**
 * A connected online store in the panel: its page, the customer's orders
 * beside a conversation and the AI profile's switch for lookups
 * (docs/COMMERCE.md). The stack has no store, so a connection and what the
 * extensions service would have read are seeded in the database.
 *
 * With E2E_SHOTS=<dir> it saves screenshots on desktop and phone, light and
 * dark.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const RUN = Date.now().toString(36);
const ADMIN = {
    name: 'Selma Store',
    email: `selma+${RUN}@example.com`,
    password: 'Shelves-full-of-mugs-52',
};
const EXTENSION = `e2e-store-${RUN}`;
const SHOP = `Mug shop ${RUN}`;
const PROVIDER = `Fake store ${RUN}`;
const PROFILE = `Store ${RUN}`;
const CUSTOMER = 'Deniz Example';
const digits = String(Date.now() % 1_000_000).padStart(6, '0');
const NUMBER = `+1 555 77${digits.slice(0, 2)} ${digits.slice(2)}`;
const phone = `+90556${digits}3`;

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

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let conversation = '';
let connection = '';
let store = '';

async function shot(name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    const size = page.viewportSize();
    for (const [device, viewport] of [
        ['desktop', { width: 1440, height: 900 }],
        ['phone', { width: 390, height: 844 }],
    ] as const) {
        await page.setViewportSize(viewport);
        for (const colorScheme of ['light', 'dark'] as const) {
            await page.emulateMedia({ colorScheme });
            await page.waitForTimeout(400);
            await page.screenshot({
                path: join(SHOTS, `${name}-${device}-${colorScheme}.png`),
            });
        }
    }
    await page.emulateMedia({ colorScheme: 'light' });
    if (size) await page.setViewportSize(size);
}

test.beforeAll(async ({ browser }) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${ADMIN.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'admin';`);
    conversation = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('Store ${RUN}', '8${digits}1', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '8${digits}2', '${NUMBER}', 'Store ${RUN}' FROM a RETURNING id),
             c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('${phone}', '${CUSTOMER}') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                   SELECT n.id, c.id, 'inbound', 'wamid.store-${RUN}-1', 'text', 'Where is my order?', 'received', 'webhook'
                   FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, 1 FROM m
        RETURNING id;`);

    context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: SHOTS ? 2 : 1,
    });
    page = await context.newPage();
    await page.goto(`/invite?token=${token}`);
    await page.getByLabel('Your name').fill(ADMIN.name);
    await page.getByLabel('Password', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Join' }).click();
    await expect(page).toHaveURL(/\/account\/security\?enroll=1/);
    await page.getByRole('button', { name: 'Set up now' }).click();
    const secret = (await page.locator('code.break-all').innerText()).trim();
    await page.getByLabel('Code from the app').fill(totp(secret));
    await page.getByRole('button', { name: 'Turn on' }).click();
    await expect(page.locator('pre span')).toHaveCount(10);
    await page.getByRole('button', { name: 'I saved them' }).click();
});

test.afterAll(async () => {
    if (connection)
        sql(`DELETE FROM extension_connections WHERE id = '${connection}';
             DELETE FROM extension_installations WHERE extension_key = '${EXTENSION}';
             DELETE FROM extension_versions WHERE key = '${EXTENSION}';`);
    sql(`DELETE FROM ai_profiles WHERE name = '${PROFILE}';
         ${dropFakePlatformAI(PROVIDER)}
         DELETE FROM settings WHERE key = 'ai';`);
    await context?.close();
});

test('without a store: no orders tab, and the store list says so', async () => {
    await page.goto(`/inbox?c=${conversation}`);
    await expect(page.getByTestId('tab-activity')).toBeVisible();
    await expect(page.getByTestId('tab-orders')).toHaveCount(0);
    await page.goto('/stores');
    await expect(page.getByText('No store connected')).toBeVisible();
});

test('the store page shows the import and reads the store again', async () => {
    // The stack publishes no integration: a version of its own is enough for
    // the connection to have an extension.
    sql(`
        INSERT INTO extension_versions (key, version, kind, runtime, content_hash, manifest, privacy, privacy_version, locales, state)
        VALUES ('${EXTENSION}', '1.0.0', 'integration', 'service', repeat('0', 64),
                '{"key": "${EXTENSION}", "version": "1.0.0", "kind": "integration", "runtime": "service", "permissions": ["stores.write"], "connection": {"auth": "api_key", "multiple": true, "fields": [{"key": "token", "type": "secret", "required": true}]}, "contributes": {"store": {"resources": ["products", "orders"], "ai_lookups": true}}}',
                '{}', 1, '{"en": {"name": "Example store"}}', 'live');`);
    connection = sql(`
        WITH i AS (INSERT INTO extension_installations (extension_key, version, language) VALUES ('${EXTENSION}', '1.0.0', 'en') RETURNING id)
        INSERT INTO extension_connections (installation_id, extension_key, name, external_url, method, status)
        SELECT id, '${EXTENSION}', '${SHOP}', 'https://shop.example.com', 'api_key', 'active' FROM i RETURNING id;`);
    expect(connection).toMatch(/^[0-9a-f-]{36}$/);
    store = sql(`
        INSERT INTO stores (connection_id, extension_key, name, url, currency, ai_lookups)
        VALUES ('${connection}', '${EXTENSION}', '${SHOP}', 'https://shop.example.com', 'TRY', true) RETURNING id;`);
    // Far-off times keep the running services away from the seeded state.
    sql(`
        INSERT INTO store_syncs (store_id, resource, mode, full_requested, items, skipped, synced_to, last_full_at, last_success_at, next_run_at)
        VALUES ('${store}', 'orders', 'changes', false, 2, 0, now(), now() - interval '2 days', now() - interval '3 minutes', now() + interval '1 day'),
               ('${store}', 'products', 'changes', false, 1, 3, now(), now() - interval '2 days', now() - interval '3 minutes', now() + interval '1 day');
        INSERT INTO store_products (store_id, external_id, name, price, currency, stock_status)
        SELECT '${store}', g::text, 'Mug ' || g, 100 + g, 'TRY', 'in_stock' FROM generate_series(1, 1250) g;
        INSERT INTO store_orders (store_id, external_id, number, status, original_status, payment_status, payment_method, currency,
                                  total, shipping_total, discount_total, phone_e164, placed_at)
        VALUES ('${store}', '1', '1042', 'shipped', 'shipped', 'paid', 'card', 'TRY', 1549.90, 49.90, 100, '${phone}', now() - interval '2 days'),
               ('${store}', '2', '1017', 'completed', 'completed', 'unpaid', 'cash_on_delivery', 'TRY', 320, 0, 0, '${phone}', now() - interval '20 days'),
               ('${store}', '3', '1050', 'processing', 'processing', 'paid', 'card', 'TRY', 9999, 0, 0, '+905559990000', now());
        INSERT INTO store_order_lines (order_id, position, name, options, quantity, unit_price, total)
        SELECT id, 0, 'Hand-painted ceramic mug with a very long name for the panel', 'Blue / Large', 2, 750, 1500
        FROM store_orders WHERE store_id = '${store}' AND external_id = '1';
        INSERT INTO store_shipments (order_id, external_id, carrier, tracking_number, tracking_url, status)
        SELECT id, 's1', 'Example Cargo', 'EX123456789TR', 'https://tracking.example.com/EX123456789TR', 'shipped'
        FROM store_orders WHERE store_id = '${store}' AND external_id = '1';`);

    await page.goto(`/market/${EXTENSION}`);
    await shot('connection');
    await page.getByTestId('connection-store').click();
    await expect(page).toHaveURL(new RegExp(`/stores/${store}$`));
    await expect(page.getByRole('heading', { name: SHOP })).toBeVisible();
    const state = page.getByTestId('store-state');
    await expect(state).toContainText('Up to date');
    await expect(state).toContainText('1,250');
    await expect(page.getByTestId('store-sync-products')).toContainText(
        '3 items could not be used',
    );
    await shot('store');

    await page.getByTestId('store-sync').click();
    await expect(
        page.getByText('The store is being read again.'),
    ).toBeVisible();
    await expect
        .poll(() =>
            sql(
                `SELECT count(*) FROM store_syncs WHERE store_id = '${store}' AND (full_requested OR mode = 'full')`,
            ),
        )
        .toBe('2');

    sql(
        `UPDATE extension_connections SET status = 'failing', error_code = 'auth' WHERE id = '${connection}'`,
    );
    await page.reload();
    await expect(state).toContainText('The keys were refused.');
    await expect(state).toContainText('Open it to correct the problem');
    await expect(page.getByTestId('store-sync')).toBeDisabled();
    await shot('store-failing');
});

test('the customer’s orders stand beside the conversation', async () => {
    await page.goto(`/inbox?c=${conversation}`);
    await page.getByTestId('tab-orders').click();
    const cards = page.getByTestId('order-card');
    await expect(cards).toHaveCount(2);
    await expect(page.getByTestId('orders-panel')).not.toContainText('1050');
    const first = cards.first();
    await expect(first).toContainText('Order 1042');
    await expect(first).toContainText('Shipped');
    await expect(first).toContainText('₺1,549.90');
    await expect(
        first.getByRole('link', { name: 'Track shipment' }),
    ).toHaveAttribute('href', 'https://tracking.example.com/EX123456789TR');

    // The second order opens with the keyboard.
    const summary = cards.nth(1).locator('summary');
    await expect(cards.nth(1).getByText('Cash on delivery')).toBeHidden();
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(cards.nth(1).getByText('Cash on delivery')).toBeVisible();
    await shot('orders');

    // On a phone the panel is a sheet over the conversation.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Show or hide details' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByTestId('order-card')).toHaveCount(2);
    await page.setViewportSize({ width: 1440, height: 900 });
});

test('the AI profile has a switch for the store', async ({ browser }) => {
    await useFakePlatformAI(browser, PROVIDER);
    sql(`UPDATE extension_connections SET status = 'active', error_code = '' WHERE id = '${connection}';
         INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = settings.value || '{"enabled": true}';`);
    await page.goto('/ai-profiles/new');
    const toggle = page.getByTestId('ai-lookups-store');
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.scrollIntoViewIfNeeded();
    await shot('ai-lookups');
    await page.getByLabel('Profile name').fill(PROFILE);
    await page.getByLabel('WhatsApp number').click();
    await page.getByRole('option', { name: NUMBER, exact: false }).click();
    await page
        .getByLabel('Instructions', { exact: true })
        .fill('You are the assistant of a mug shop.');
    await page.getByTestId('ai-profile-save').click();
    await expect(page).toHaveURL(/\/ai-profiles\/[0-9a-f-]{36}$/);
    expect(
        sql(`SELECT lookups FROM ai_profiles WHERE name = '${PROFILE}'`),
    ).toBe('["store"]');
});

test('the test console looks things up in sample data', async () => {
    const console_ = page.getByTestId('ai-test-console');
    await console_
        .getByRole('textbox')
        .first()
        .fill('fake:tool:search_products {"query": "mug"}');
    await page.getByTestId('ai-test-run').click();
    await expect(page.getByTestId('ai-test-lookups')).toBeVisible();
    const reply = page.getByTestId('ai-test-reply');
    await expect(reply).toContainText('Sample Mug');
    // The workspace's own catalogue ("Mug 1") stays out of the console.
    await expect(reply).not.toContainText(SHOP);
    // A long word without a break (a link) does not widen a phone's page.
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId('ai-test-lookups').scrollIntoViewIfNeeded();
    await shot('console');
});

test('the AI looks orders up, and refuses those of another number', async () => {
    const ask = (n: number, body: string) =>
        sql(`WITH m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                        SELECT phone_number_id, contact_id, 'inbound', 'wamid.store-${RUN}-${n}', 'text', '${body}', 'received', 'webhook'
                        FROM conversations WHERE id = '${conversation}' RETURNING id, occurred_at),
                  c AS (UPDATE conversations SET last_message_id = m.id, last_message_at = m.occurred_at,
                               last_inbound_at = m.occurred_at, updated_at = now()
                        FROM m WHERE conversations.id = '${conversation}' RETURNING m.id)
             INSERT INTO outbox_events (topic, payload)
             SELECT 'task:ai:reply', jsonb_build_object('conversation_id', '${conversation}', 'message_id', c.id) FROM c;
             NOTIFY outbox;`);
    await page.goto(`/inbox?c=${conversation}`);
    await page.getByTestId('tab-activity').click();
    const owner = page.getByTestId('owner-badge');
    await owner.click();
    await page.getByTestId('hand-to-ai').click();
    await expect(owner).toHaveAttribute('data-owner', 'ai');
    const replies = page.locator('[data-testid="message"][data-ai="true"]');
    await expect(replies).toHaveCount(1, { timeout: 45_000 });

    ask(2, 'fake:tool:get_order {"order_number": "1042"}');
    await expect(replies).toHaveCount(2, { timeout: 45_000 });
    await expect(replies.nth(1)).toContainText('1042');
    ask(3, 'fake:tool:get_order {"order_number": "1050"}');
    await expect(replies).toHaveCount(3, { timeout: 45_000 });
    await expect(replies.nth(2)).not.toContainText('9999');

    const items = page.getByTestId('activity-item');
    await expect(
        items.filter({ hasText: 'The AI looked up an order: 1 found.' }),
    ).toHaveCount(1);
    await expect(
        items.filter({ hasText: 'The AI did not share an order' }),
    ).toHaveCount(1);
    // The timeline names the lookup, never what it found.
    await expect(page.getByTestId('activity')).not.toContainText(
        'EX123456789TR',
    );
    await shot('timeline');
});
