import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { totp } from './totp';

/**
 * An extension that knows the customers (docs/EXTENSIONS.md 13.8): the
 * customer's card beside a conversation and the extension's page with its
 * settings, people and log. The stack has no extensions service, so what it
 * would have read is seeded in the database, and what a member asks for
 * stays queued.
 *
 * With E2E_SHOTS=<dir> it saves screenshots on desktop and phone, light and
 * dark.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const RUN = Date.now().toString(36);
const ADMIN = {
    name: `Selma ${RUN}`,
    email: `cards+${RUN}@example.com`,
    password: 'Index-cards-in-a-box-52',
};
const EXTENSION = `e2e-crm-${RUN}`;
const digits = String(Date.now() % 1_000_000).padStart(6, '0');
const phone = `+90557${digits}4`;

const MANIFEST = {
    key: EXTENSION,
    version: '1.0.0',
    name: 'name',
    kind: 'integration',
    runtime: 'service',
    permissions: ['contacts.read', 'contacts.write', 'automations.extend'],
    connection: {
        auth: 'oauth2',
        multiple: false,
        fields: [{ key: 'url', type: 'url', label: 'field.url' }],
        oauth: { flow: 'authorization_code', fields: ['url'] },
    },
    settings: [
        {
            key: 'assign',
            type: 'toggle',
            label: 'setting.assign',
            default: false,
        },
        {
            key: 'mapping',
            type: 'field_mapping',
            label: 'setting.mapping',
            source_fields: [{ key: 'stage', label: 'var.stage' }],
        },
    ],
    contributes: {
        option_sources: [{ id: 'people', label: 'people.label' }],
        people: { label: 'people.label', help: 'people.help' },
        contact_cards: [
            {
                id: 'customer',
                label: 'card.label',
                create: 'create_customer',
                actions: ['add_note', 'create_task'],
                fields: [
                    { key: 'person', label: 'people.one', type: 'text' },
                    { key: 'stage', label: 'var.stage', type: 'badge' },
                    { key: 'quote', label: 'card.quote', type: 'money' },
                    { key: 'note', label: 'card.note', type: 'note' },
                ],
            },
        ],
        automation_triggers: [
            { id: 'customer_created', label: 'point.created' },
        ],
        automation_actions: [
            {
                id: 'create_customer',
                label: 'point.create',
                params: [{ key: 'name', type: 'text', label: 'param.name' }],
            },
            {
                id: 'add_note',
                label: 'point.note',
                params: [
                    {
                        key: 'text',
                        type: 'textarea',
                        label: 'param.note',
                        required: true,
                    },
                ],
            },
            {
                id: 'create_task',
                label: 'point.task',
                params: [
                    {
                        key: 'title',
                        type: 'text',
                        label: 'param.title',
                        required: true,
                    },
                    { key: 'due_at', type: 'datetime', label: 'param.due' },
                    {
                        key: 'assignee',
                        type: 'select',
                        label: 'people.one',
                        options_from: 'people',
                    },
                ],
            },
        ],
    },
};
const TEXTS = {
    name: 'Example CRM',
    'field.url': 'CRM address',
    'setting.assign': 'Assign conversations to the representative',
    'setting.mapping': 'Field mapping',
    'people.label': 'Representatives',
    'people.help': 'Matched to your members by e-mail address.',
    'people.one': 'Representative',
    'card.label': 'CRM record',
    'card.quote': 'Open quotation',
    'card.note': 'Last note',
    'var.stage': 'Stage',
    'point.created': 'Example CRM: new customer',
    'point.create': 'Example CRM: create customer',
    'point.note': 'Example CRM: add note',
    'point.task': 'Example CRM: create task',
    'param.name': 'Name',
    'param.note': 'Note',
    'param.title': 'Task',
    'param.due': 'Due date',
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
            'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let conversation = '';
let contact = '';
let connection = '';

async function shot(name: string, fullPage = false) {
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
                fullPage,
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
    [conversation, contact] = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('Cards ${RUN}', '9${digits}1', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '9${digits}2', '+1 555 76${digits.slice(0, 2)} ${digits.slice(2)}', 'Cards ${RUN}' FROM a RETURNING id),
             c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('${phone}', 'Deniz Example') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                   SELECT n.id, c.id, 'inbound', 'wamid.cards-${RUN}-1', 'text', 'Is my quotation ready?', 'received', 'webhook'
                   FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, 1 FROM m
        RETURNING id || ' ' || contact_id;`).split(' ') as [string, string];
    sql(`INSERT INTO extension_versions (key, version, kind, runtime, content_hash, manifest, privacy, privacy_version, locales, state)
         VALUES ('${EXTENSION}', '1.0.0', 'integration', 'service', repeat('0', 64), $m$${JSON.stringify(MANIFEST)}$m$,
                 '{}', 1, $m$${JSON.stringify({ en: TEXTS })}$m$, 'live');`);
    connection = sql(`
        WITH i AS (INSERT INTO extension_installations (extension_key, version, language) VALUES ('${EXTENSION}', '1.0.0', 'en') RETURNING id)
        INSERT INTO extension_connections (installation_id, extension_key, name, external_url, method, status)
        SELECT id, '${EXTENSION}', 'crm.example.com', 'https://crm.example.com', 'oauth2', 'active' FROM i RETURNING id;`);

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
    sql(`DELETE FROM extension_connections WHERE extension_key = '${EXTENSION}';
         DELETE FROM extension_installations WHERE extension_key = '${EXTENSION}';
         DELETE FROM extension_versions WHERE key = '${EXTENSION}';`);
    await context?.close();
});

const page_ = () => page.goto(`/market/${EXTENSION}`);

test('an extension’s page before anything was synced', async () => {
    await page_();
    await expect(page.getByTestId('log-empty')).toHaveText('Nothing here yet.');
    await expect(page.getByTestId('extension-people')).toContainText(
        'Nobody has been read yet.',
    );
    await shot('page-empty', true);
    await page.goto(`/market/${EXTENSION}?connect_error=denied`);
    await expect(page.getByTestId('connect-error')).toContainText(
        'The connection was not approved.',
    );
});

test('settings, people and the log with "Try again"', async () => {
    sql(`INSERT INTO extension_people (connection_id, external_id, name, email)
         VALUES ('${connection}', '7', 'Rep One', 'one@example.com'), ('${connection}', '8', 'Rep Two', 'two@example.com');
         INSERT INTO extension_options (connection_id, source, options)
         VALUES ('${connection}', 'people', '[{"value": "7", "label": "Rep One"}, {"value": "8", "label": "Rep Two"}]');
         INSERT INTO extension_deliveries (connection_id, topic, dedup_key, payload, status, processed_at)
         VALUES ('${connection}', 'customer.created', 'e1', '{}', 'processed', now());
         INSERT INTO extension_operations (connection_id, kind, action, source, contact_id, params, status, attempts, error_code, finished_at)
         VALUES ('${connection}', 'action', 'add_note', 'automation', '${contact}', '{"text": "x"}', 'failed', 12, 'unreachable', now());`);
    await page_();
    const settings = page.getByTestId('extension-settings');
    await settings.getByRole('switch').click();
    await expect(page.getByText('Setting saved.').first()).toBeVisible();
    await settings.getByLabel('Stage').click();
    await page.getByRole('option', { name: 'Variable 1' }).click();
    await expect
        .poll(() =>
            sql(
                `SELECT settings FROM extension_installations WHERE extension_key = '${EXTENSION}'`,
            ),
        )
        .toBe('{"assign": true, "mapping": {"stage": "var1"}}');

    const people = page.getByTestId('extension-people');
    await people.getByLabel('Which member is Rep Two?').click();
    await page.getByRole('option', { name: ADMIN.name }).click();
    await expect(people.getByLabel('Which member is Rep Two?')).toContainText(
        ADMIN.name,
    );
    await page.reload();
    await expect(people.getByLabel('Which member is Rep Two?')).toContainText(
        ADMIN.name,
    );

    const rows = page.getByTestId('log-entry');
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: 'new customer' })).toHaveCount(1);
    await shot('page', true);
    await page
        .getByTestId('extension-log')
        .getByText('Failed', { exact: true })
        .first()
        .click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('The address cannot be reached.');
    await rows.getByTestId('log-retry').click();
    await expect(rows).toContainText('Waiting');
    await expect(rows.getByTestId('log-retry')).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.setViewportSize({ width: 1440, height: 900 });
});

test('the customer’s card stands beside the conversation', async () => {
    const synced = (found: boolean) =>
        sql(`INSERT INTO extension_contacts (connection_id, contact_id, external_id, external_url, card, synced_at)
             VALUES ('${connection}', '${contact}', '${found ? '1001' : ''}', '${found ? 'https://crm.example.com/customers/1001' : ''}',
                     '${
                         found
                             ? JSON.stringify({
                                   person: { value: 'Rep Two' },
                                   stage: {
                                       value: 'quoted',
                                       label: 'Quotation given',
                                   },
                                   quote: {
                                       value: '12500.50',
                                       currency: 'TRY',
                                       label: 'Q-104',
                                   },
                                   note: {
                                       value: 'Call after the holidays.',
                                       at: '2026-01-05T09:00:00Z',
                                   },
                               })
                             : '{}'
                     }', now() + interval '1 hour')
             ON CONFLICT (connection_id, contact_id) DO UPDATE SET external_id = excluded.external_id, external_url = excluded.external_url,
                    card = excluded.card, synced_at = excluded.synced_at;`);
    synced(false);
    await page.goto(`/inbox?c=${conversation}`);
    const card = page.getByTestId('contact-card');
    await expect(card).toContainText('No customer has this number.');
    await expect(card.getByTestId('card-action-create_customer')).toBeVisible();
    await shot('card-new');

    synced(true);
    await page.reload();
    await expect(card).toContainText('Quotation given');
    await expect(card).toContainText('₺12,500.50');
    await expect(
        card.getByRole('link', { name: 'Open in the CRM' }),
    ).toHaveAttribute('href', 'https://crm.example.com/customers/1001');
    await shot('card');

    // On a phone the card is in the sheet over the conversation.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Show or hide details' }).click();
    const sheet = page.getByRole('dialog').getByTestId('contact-card');
    await expect(sheet).toContainText('Quotation given');
    if (SHOTS) {
        await page.waitForTimeout(600);
        await page.screenshot({ path: join(SHOTS, 'card-sheet-phone.png') });
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 900 });

    await card.getByTestId('card-action-create_task').click();
    await expect(card.getByTestId('card-action-save')).toBeDisabled();
    await card.getByLabel('Task').fill('Call back');
    await card.getByLabel('Representative').click();
    await page.getByRole('option', { name: 'Rep Two' }).click();
    await shot('card-task');
    await card.getByTestId('card-action-save').click();
    // Nobody takes the task here: the member is told it goes on.
    await expect(page.getByText('Queued; it is written')).toBeVisible();
    expect(
        sql(
            `SELECT params FROM extension_operations WHERE connection_id = '${connection}' AND action = 'create_task'`,
        ),
    ).toBe('{"title": "Call back", "assignee": "8"}');

    sql(
        `UPDATE extension_connections SET status = 'failing', error_code = 'revoked' WHERE id = '${connection}'`,
    );
    await page.reload();
    await expect(page.getByTestId('contact-card-problem')).toContainText(
        'ended on the other side',
    );
    await expect(card).toContainText('Quotation given');
    await expect(card.getByTestId('card-action-add_note')).toHaveCount(0);
    await shot('card-disconnected');
    await page_();
    await shot('page-disconnected', true);
});
