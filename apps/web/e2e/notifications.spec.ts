import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { PLATFORM } from './platform';

/**
 * The inbox's live updates and the notification center.
 *
 * - Two agents of tenant #1 see a new conversation and its messages live,
 *   also after Centrifugo restarts (reconnect, resubscribe, recovery or
 *   /realtime/sync).
 * - The bell receives a notification live (a notify:deliver task the
 *   worker turns into a notification and a user-channel event) and marks
 *   it read; the preferences page saves.
 * - After a workspace switch at the shared app host the connection
 *   follows the new workspace: its notifications arrive, the previous
 *   workspace's do not.
 *
 * Messages and events are seeded in the database together with the outbox
 * rows the API would write (the E2E stack has no Meta webhooks for tenant
 * #1); the worker relays them like any other. Needs identity.spec.ts (ari
 * and the password hash to reuse).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const TENANT1 = '00000000-0000-0000-0000-000000000001';
const PASSWORD = 'Another-strong-pass-73'; // gitleaks:allow (ari's, identity.spec.ts)
const ARI = 'ari@example.com';
const ANI = 'ani@example.com'; // a second agent of tenant #1
const NIA = 'nia@example.com'; // owner of notify-a and notify-b (shared host)
const APP = PLATFORM.platformUrl;
const SHOTS = process.env.E2E_SCREENSHOTS;

function sql(query: string, tenant?: string): string {
    const opts = tenant ? `PGOPTIONS="-c app.tenant_id=${tenant}" ` : '';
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
            `${opts}psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"`,
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

function compose(...args: string[]) {
    execFileSync('docker', ['compose', '-p', PROJECT, ...args], {
        cwd: '../..',
        stdio: 'inherit',
    });
}

async function shot(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, name), fullPage: false });
}

/** Queues a notification for a user, as notify.Send does. */
function notifyUser(tenant: string, userId: string, actor: string) {
    const key = `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sql(
        `INSERT INTO outbox_events (topic, payload) VALUES ('task:notify:deliver', jsonb_build_object(
            'kind', 'conversation.assigned', 'users', jsonb_build_array('${userId}'),
            'params', jsonb_build_object('actor', '${actor}', 'contact', 'Deniz Müşteri'),
            'link', '/inbox', 'key', '${key}'));
         NOTIFY outbox;`,
        tenant,
    );
}

async function signIn(page: Page, email: string, url = '/login') {
    await page.goto(url);
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
}

async function agent(browser: Browser, email: string) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signIn(page, email);
    return { ctx, page };
}

let ariId = '';
let niaId = '';
let idA = '';
let idB = '';

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(`SELECT password_hash FROM users WHERE email = '${ARI}'`);
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    sql(`
        INSERT INTO users (email, name, password_hash, email_verified_at)
        SELECT e, n, password_hash, now() FROM users,
            (VALUES ('${ANI}', 'Ani Agent'), ('${NIA}', 'Nia Notify')) AS v(e, n)
        WHERE email = '${ARI}'
        ON CONFLICT (email) DO NOTHING;
        INSERT INTO tenants (slug, name, plan_key) VALUES ('notify-a', 'Notify A E2E', 'growth'), ('notify-b', 'Notify B E2E', 'growth')
        ON CONFLICT (slug) DO NOTHING;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT t.id, u.id, r.id FROM tenants t, users u, roles r
        WHERE (t.slug, u.email, r.key) IN (('notify-a', '${NIA}', 'owner'), ('notify-b', '${NIA}', 'owner'))
        ON CONFLICT DO NOTHING;
        INSERT INTO tenant_memberships (tenant_id, user_id, role_id)
        SELECT '${TENANT1}', u.id, r.id FROM users u, roles r WHERE u.email = '${ANI}' AND r.key = 'agent'
        ON CONFLICT DO NOTHING;`);
    ariId = sql(`SELECT id FROM users WHERE email = '${ARI}'`);
    niaId = sql(`SELECT id FROM users WHERE email = '${NIA}'`);
    idA = sql(`SELECT id FROM tenants WHERE slug = 'notify-a'`);
    idB = sql(`SELECT id FROM tenants WHERE slug = 'notify-b'`);
});

test('two agents see a new conversation and its messages live, also after Centrifugo restarts', async ({
    browser,
}) => {
    const a = await agent(browser, ARI);
    const b = await agent(browser, ANI);
    for (const p of [a.page, b.page]) await p.goto('/inbox');

    // A customer writes in: an unassigned conversation, announced to the
    // pool both agents follow.
    const conv = sql(
        `WITH acc AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                      VALUES ('E2E P6', '900000000601', '\\x00', 'disabled') RETURNING id),
              n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                    SELECT id, '900000000602', '+1 555 0601', 'P6 Shop' FROM acc RETURNING id),
              c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('+905556660001', 'Canlı Müşteri') RETURNING id),
              m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                    SELECT n.id, c.id, 'inbound', 'wamid.p6-1', 'text', 'Canlı mısınız?', 'received', 'webhook'
                    FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at)
         INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count)
         SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, 1 FROM m RETURNING id;`,
        TENANT1,
    );
    const announce = () =>
        sql(
            `INSERT INTO outbox_events (topic, payload)
             SELECT 'rt:inbox:unassigned', jsonb_build_object('type', 'conversation.updated', 'v', 1,
                    'id', gen_random_uuid(), 'ts', now(), 'conversation_id', id, 'status', status,
                    'unread_count', unread_count)
             FROM conversations WHERE id = '${conv}';
             NOTIFY outbox;`,
            TENANT1,
        );
    announce();
    for (const p of [a.page, b.page]) {
        await expect(
            p
                .getByTestId('conversation-item')
                .filter({ hasText: 'Canlı Müşteri' }),
        ).toContainText('Canlı mısınız?');
    }
    // A opens it; another message appends live in A's thread and B's list.
    await a.page
        .getByTestId('conversation-item')
        .filter({ hasText: 'Canlı Müşteri' })
        .click();
    await expect(a.page.getByTestId('thread-title')).toHaveText(
        'Canlı Müşteri',
    );
    const addMessage = (wamid: string, body: string) =>
        sql(
            `WITH m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                        SELECT phone_number_id, contact_id, 'inbound', '${wamid}', 'text', '${body}', 'received', 'webhook'
                        FROM conversations WHERE id = '${conv}' RETURNING id, occurred_at)
             UPDATE conversations SET last_message_id = m.id, last_message_at = m.occurred_at, unread_count = unread_count + 1,
                    updated_at = now()
             FROM m WHERE conversations.id = '${conv}';`,
            TENANT1,
        );
    addMessage('wamid.p6-2', 'Siparişim yolda mı?');
    announce();
    await expect(
        a.page
            .getByTestId('message')
            .filter({ hasText: 'Siparişim yolda mı?' }),
    ).toBeVisible();
    await expect(
        b.page
            .getByTestId('conversation-item')
            .filter({ hasText: 'Canlı Müşteri' }),
    ).toContainText('Siparişim yolda mı?');
    await shot(a.page, 'inbox-live.png');

    // Centrifugo goes away (history lost) while a message arrives: both
    // panels reconnect, resubscribe and catch up without a reload.
    compose('stop', 'centrifugo');
    addMessage('wamid.p6-3', 'Hâlâ buradayım');
    announce();
    compose('start', 'centrifugo');
    await expect(
        a.page.getByTestId('message').filter({ hasText: 'Hâlâ buradayım' }),
    ).toBeVisible({ timeout: 60_000 });
    await expect(
        b.page
            .getByTestId('conversation-item')
            .filter({ hasText: 'Canlı Müşteri' }),
    ).toContainText('Hâlâ buradayım', { timeout: 60_000 });
    await a.ctx.close();
    await b.ctx.close();

    // The network of the started container settles up to two seconds later,
    // and the next test would open a page without some of its scripts (see
    // realtime.spec.ts).
    await new Promise((done) => setTimeout(done, 5_000));
});

test('the bell receives a notification live and marks it read', async ({
    page,
}) => {
    await signIn(page, ARI);
    const bell = page.getByTestId('notification-bell');
    await expect(bell).toBeVisible();
    await expect(page.getByTestId('notification-badge')).toHaveCount(0);
    notifyUser(TENANT1, ariId, 'Deniz Kaya');
    // No reload: the worker delivers, Centrifugo announces, the bell updates.
    await expect(page.getByTestId('notification-badge')).toHaveText('1', {
        timeout: 30_000,
    });
    await expect(
        page.getByText('Deniz Kaya assigned you a conversation').first(),
    ).toBeVisible();
    await bell.click();
    const panel = page.getByTestId('notification-panel');
    const item = panel.getByTestId('notification').first();
    await expect(item).toContainText('Deniz Kaya assigned you a conversation');
    await expect(item).toHaveAttribute('data-read', 'false');
    await shot(page, 'bell-panel.png');
    await item.click();
    await expect(page).toHaveURL(/\/inbox/);
    await expect(page.getByTestId('notification-badge')).toHaveCount(0);
    expect(
        sql(
            `SELECT count(*) FROM notifications WHERE user_id = '${ariId}' AND read_at IS NULL`,
            TENANT1,
        ),
    ).toBe('0');

    // The full list.
    await page.goto('/notifications');
    await expect(page.getByTestId('notification').first()).toContainText(
        'Deniz Kaya assigned you a conversation',
    );
    await shot(page, 'notifications-page.png');
});

test('notification preferences are saved', async ({ page }) => {
    await signIn(page, ARI);
    await page.goto('/account/notifications');
    const row = page.locator(
        '[data-testid="notification-pref"][data-kind="conversation.message"]',
    );
    const push = row.locator('[data-channel="push"]');
    await expect(push).toHaveAttribute('data-state', 'checked');
    await push.click();
    await page.getByRole('radio', { name: /^Every hour/ }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Notification settings saved.')).toBeVisible();
    await page.reload();
    await expect(push).toHaveAttribute('data-state', 'unchecked');
    await expect(
        page.getByRole('radio', { name: /^Every hour/ }),
    ).toBeChecked();
    // Push is not set up on the stack: the page says so.
    await expect(page.getByTestId('push-card')).toContainText(
        'Push notifications are not set up',
    );
    await shot(page, 'preferences.png');
    await page.getByRole('button', { name: 'Use workspace defaults' }).click();
    await expect(page.getByText('Notification settings saved.')).toBeVisible();
    await expect(push).toHaveAttribute('data-state', 'checked');
});

test('after a workspace switch at the shared host the connection follows the new workspace', async ({
    page,
}) => {
    // Start in B, then switch to A from the sidebar (a Server Action: the
    // panel layout stays mounted).
    await signIn(page, NIA, `${APP}/login?workspace=${idB}`);
    // An owner's first sign-in opens the setup; on to the panel.
    await page.goto(APP + '/');
    await expect(page.getByTestId('notification-bell')).toBeVisible();
    await page.getByTestId('workspace-switcher').click();
    await page.getByRole('menuitem', { name: /Notify A E2E/ }).click();
    // Now in A: its entry in the switcher is the current (disabled) one.
    // The switch lands with a redirect that renders the panel again and
    // closes a menu opened meanwhile, so open it again until it shows A.
    await expect(page).not.toHaveURL(/\/login/);
    await expect(async () => {
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await page.getByTestId('workspace-switcher').click({ timeout: 2_000 });
        await expect(
            page.getByRole('menuitem', { name: /Notify A E2E/ }),
        ).toBeDisabled({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    // B's event must not reach the panel of A; A's arrives live.
    notifyUser(idB, niaId, 'Old Workspace');
    notifyUser(idA, niaId, 'New Workspace');
    await expect(page.getByTestId('notification-badge')).toHaveText('1', {
        timeout: 30_000,
    });
    await page.getByTestId('notification-bell').click();
    const panel = page.getByTestId('notification-panel');
    await expect(panel.getByTestId('notification')).toHaveCount(1);
    await expect(panel).toContainText('New Workspace assigned you');
    await expect(panel).not.toContainText('Old Workspace');
    await shot(page, 'workspace-switch.png');
});
