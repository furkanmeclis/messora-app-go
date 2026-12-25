import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * The workspace home: what waits, ranked, with one action per row; the
 * week's figures; campaigns sending now. Needs identity.spec.ts to have run
 * first: the user below reuses the agent's password hash, and the agent
 * signs in as is. Like campaigns.spec.ts, the account is seeded disabled,
 * so the real engine fails each send at once and the campaign still
 * completes, its progress arriving over Centrifugo. An escalation is seeded
 * together with the event the AI would publish. The fresh workspace's home
 * is checked in signup.spec.ts, the only spec with a new workspace.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const USER = { email: 'otto@example.com', password: 'Another-strong-pass-73' };
// identity.spec.ts invites Ari with the Agent role.
const AGENT = { email: 'ari@example.com', password: 'Another-strong-pass-73' };
const PERMISSIONS = [
    'campaigns.read',
    'campaigns.start',
    'campaigns.pause',
    'conversations.read',
    'conversations.read_all',
    'automations.read',
    'channels.read',
    'settings.read',
    'contacts.read',
];
const TAG = String(Date.now()).slice(-6);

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
            // Rows written here belong to tenant #1, the stack's only tenant
            // (the tenant_id column defaults to the session's app.tenant_id).
            'PGOPTIONS="-c app.tenant_id=00000000-0000-0000-0000-000000000001" psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

async function signIn(page: Page, user = USER, firstName = 'Otto') {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(user.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading(firstName) }),
    ).toBeVisible();
}

function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return () => expect(errors, 'browser errors').toEqual([]);
}

/**
 * An unassigned conversation the AI escalated to the pool, `daysAgo` days
 * ago.
 */
function escalation(
    phone: string,
    name: string,
    pn: string,
    daysAgo = 0,
): string {
    const id = sql(`
        WITH c AS (INSERT INTO contacts (phone_e164, name) VALUES ('${phone}', '${name}') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                   SELECT '${pn}', id, 'inbound', 'wamid.ops-${TAG}-${phone.slice(-2)}', 'text', 'Bir insanla görüşmek istiyorum',
                          'received', 'webhook' FROM c RETURNING id, contact_id, occurred_at),
             v AS (INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at,
                                              unread_count, owner_type, waiting_since)
                   SELECT contact_id, '${pn}', id, occurred_at, occurred_at, 1, 'human', occurred_at FROM m RETURNING id)
        SELECT id FROM v;`);
    // A statement does not see rows its own CTEs insert: a second one links
    // the pending escalation.
    sql(`
        WITH h AS (INSERT INTO conversation_handoffs (conversation_id, from_type, to_type, reason, actor_type, created_at)
                   VALUES ('${id}', 'ai', 'pool', 'customer_request', 'ai', now() - interval '${daysAgo} days') RETURNING id)
        UPDATE conversations SET pending_handoff_id = h.id FROM h WHERE conversations.id = '${id}';`);
    return id;
}

test.describe.configure({ mode: 'serial' });

let pn = '';

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(
        hash,
        'identity.spec.ts must run first (it creates ari@example.com)',
    ).toMatch(/^\$argon2id\$/);
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_ops', 'Operations (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${USER.email}', 'Otto Operations', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
    pn = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('E2E Ops ${TAG}', '8001${TAG}', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name,
                                              quality_rating, messaging_limit)
                   SELECT id, '8002${TAG}', '+1 555 8${TAG}', 'E2E Ops Shop', 'GREEN', 'TIER_1K' FROM a
                   RETURNING id, account_id),
             t AS (INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
                   SELECT account_id, 'e2e-ops-${TAG}', 'e2e_ops', 'en_US', 'MARKETING', 'APPROVED',
                          '[{"type":"BODY","text":"Hi, our sale starts today."}]'::jsonb FROM n)
        SELECT id FROM n;`);
    sql(`INSERT INTO contacts (phone_e164, name) VALUES
             ('+90544${TAG}1', 'Ece Ops'), ('+90544${TAG}2', 'Can Ops'), ('+90544${TAG}3', 'Deniz Ops');`);
});

test('the home ranks what waits and its first action opens the inbox', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    // Older than any Meta event of the other specs (those are within 7
    // days): the people-waiting row is the oldest danger row, so it is
    // first whatever else the shared workspace holds.
    escalation(`+90533${TAG}1`, `Ayşe Bekliyor ${TAG}`, pn, 30);
    sql(`
        WITH a AS (INSERT INTO automations (name, trigger_type, steps, program)
                   VALUES ('E2E Ops flow ${TAG}', 'message_received', '[]', '[]') RETURNING id)
        INSERT INTO automation_runs (automation_id, automation_version, event_key, event, status, error, error_code,
                                     attempt, finished_at)
        SELECT id, 1, 'ops-${TAG}', '{}', 'failed', 'HTTP step answered 500', 'retries_exhausted', 3, now() FROM a;`);

    await signIn(page);
    await expect(page.getByTestId('ops-center')).toBeVisible();
    await expect(page.getByTestId('topbar')).toHaveAttribute(
        'data-realtime',
        'connected',
    );
    await expect(page.getByTestId('home-heading')).toHaveText(
        /Some things are waiting for you/,
    );

    const first = page.getByTestId('attention-row').first();
    await expect(first).toHaveAttribute('data-tone', 'danger');
    await expect(first).toContainText(
        /\d+ customers? (is|are) waiting for a person/,
    );
    await expect(first).toContainText('The longest has waited');
    // The failed run is a row of its own; zeros never are.
    await expect(
        page.getByTestId('attention-row').filter({
            hasText: /automation runs? failed in the last 24 hours/,
        }),
    ).toHaveCount(1);
    // The conversation and automation lists and the activity chart left
    // the home; their urgent parts are the rows above.
    await expect(page.getByTestId('ops-escalation-row')).toHaveCount(0);
    await expect(page.getByTestId('ops-failed-run-row')).toHaveCount(0);
    await expect(page.getByTestId('ops-sparkline')).toHaveCount(0);

    // The first danger row's action is the primary button.
    const open = first.getByRole('link', { name: 'Open inbox' });
    await expect(open).toHaveAttribute('data-variant', 'default');
    await open.click();
    await expect(page).toHaveURL(/\/inbox\?ai=waiting_human/);
    noErrors();
});

test('a new escalation counts on the first row live', async ({ page }) => {
    const noErrors = watchErrors(page);
    await signIn(page);
    await expect(page.getByTestId('topbar')).toHaveAttribute(
        'data-realtime',
        'connected',
    );
    const first = page.getByTestId('attention-row').first();
    const waiting = /(\d+) customers? (?:is|are) waiting for a person/;
    await expect(first).toContainText(waiting);
    const before = Number(waiting.exec(await first.innerText())![1]);

    // The AI escalates: the conversation and the event it publishes.
    const id = escalation(`+90533${TAG}2`, `Burak Canlı ${TAG}`, pn);
    sql(`INSERT INTO outbox_events (topic, payload) VALUES ('rt:inbox:all',
             jsonb_build_object('type', 'conversation.handoff', 'v', 1, 'id', gen_random_uuid(), 'ts', now(),
                                'conversation_id', '${id}', 'owner_type', 'human', 'ai_mode', 'off',
                                'reason', 'customer_request', 'pending', true, 'assignee_id', null));
         NOTIFY outbox;`);
    await expect(first).toContainText(
        `${before + 1} customers are waiting for a person`,
        { timeout: 30_000 },
    );
    await first.getByRole('link', { name: 'Open inbox' }).click();
    await expect(page).toHaveURL(/\/inbox\?ai=waiting_human/);
    // Leave no pending escalation behind for the specs after this one.
    sql(
        `UPDATE conversations SET pending_handoff_id = NULL WHERE id = '${id}'`,
    );
    noErrors();
});

test('sending now follows a campaign live and resumes it', async ({ page }) => {
    const noErrors = watchErrors(page);
    const campaign = `E2E Ops sale ${TAG}`;
    sql(`
        WITH k AS (INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language,
                                          template_params, audience, total_recipients, started_at, paused_at,
                                          paused_reason)
                   VALUES ('${campaign}', 'paused', '${pn}', 'e2e_ops', 'en_US', '{}', '{"all":true}', 3, now(), now(),
                           'manual') RETURNING id),
             e AS (INSERT INTO campaign_events (campaign_id, kind)
                   SELECT k.id, kind FROM k, unnest(ARRAY['started', 'materialized']) kind)
        INSERT INTO campaign_recipients (campaign_id, contact_id, phone_e164)
        SELECT k.id, c.id, c.phone_e164 FROM k, contacts c WHERE c.phone_e164 LIKE '+90544${TAG}_';`);

    await signIn(page);
    await expect(page.getByTestId('topbar')).toHaveAttribute(
        'data-realtime',
        'connected',
    );
    // A campaign paused by hand waits for the user: a warning row.
    const paused = page
        .getByTestId('attention-row')
        .filter({ hasText: `Campaign “${campaign}” is paused` });
    await expect(paused).toHaveAttribute('data-tone', 'warning');

    const row = page
        .getByTestId('home-sending')
        .getByTestId('ops-campaign-row')
        .filter({ hasText: campaign });
    await expect(row.getByTestId('campaign-status')).toHaveAttribute(
        'data-status',
        'paused',
    );

    // Resume from the home with the pre-resume summary; the engine sends,
    // the campaign completes and leaves the card and the list, without a
    // reload.
    await row.getByTestId('resume-open').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('preview-remaining')).toHaveText('3');
    await dialog.getByTestId('resume-confirm').click();
    await expect(row).toHaveCount(0, { timeout: 60_000 });
    await expect(paused).toHaveCount(0);
    noErrors();
});

test('an agent home shows no figure the agent may not read', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page, AGENT, 'Ari');
    await expect(page.getByTestId('ops-center')).toBeVisible();
    await expect(
        page.getByRole('heading', {
            name: 'Waiting for you',
            exact: true,
        }),
    ).toBeVisible();
    // Incoming messages, first response, closed and AI-only conversations
    // need conversations.read_all: the API leaves them out.
    for (const figure of ['inbound', 'firstResponse', 'closed', 'aiOnly']) {
        await expect(
            page.locator(
                `[data-testid="trend-figure"][data-figure="${figure}"]`,
            ),
        ).toHaveCount(0);
    }
    for (const card of ['home-trend', 'home-numbers', 'home-people'])
        await expect(page.getByTestId(card)).toHaveCount(0);
    noErrors();
});

test('the figures follow the period, which the address keeps', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    // The numbers are only compared where more than one has messages.
    sql(`
        WITH n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name,
                                              quality_rating, messaging_limit)
                   SELECT account_id, '8003${TAG}', '+1 555 9${TAG}', 'E2E Ops Branch', 'GREEN', 'TIER_1K'
                   FROM phone_numbers WHERE id = '${pn}' RETURNING id)
        INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
        SELECT n.id, c.id, 'inbound', 'wamid.ops-${TAG}-branch', 'text', 'Hello', 'received', 'webhook'
        FROM n, contacts c WHERE c.phone_e164 = '+90544${TAG}1';`);
    await signIn(page);
    // Every card loads its own part.
    await expect(
        page.locator('[data-testid="trend-figure"][data-figure="inbound"]'),
    ).toBeVisible();
    await expect(page.getByTestId('home-numbers')).toContainText('%');
    await expect(page.getByTestId('home-trend').locator('svg')).not.toHaveCount(
        0,
    );
    await expect(page.getByTestId('home-period')).toContainText('Before:');

    await page.getByTestId('period-open').click();
    await page.getByTestId('period-30d').click();
    await expect(page).toHaveURL(/\?period=30d$/);
    await expect(page.getByTestId('period-open')).toContainText('Last 30 days');
    await page.getByTestId('period-compare').click();
    await expect(page).toHaveURL(/period=30d&compare=0$/);
    await expect(page.getByTestId('home-period')).not.toContainText('Before:');

    await page.reload();
    await expect(page.getByTestId('period-open')).toContainText('Last 30 days');
    await expect(page.getByTestId('period-compare')).not.toBeChecked();

    // Two days on the calendar, in either order.
    await page.getByTestId('period-open').click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.locator('[data-day$="-12"]').click();
    await page.locator('[data-day$="-10"]').click();
    await expect(page).toHaveURL(/from=\d{4}-\d{2}-10&to=\d{4}-\d{2}-12/);
    noErrors();
});

test('the home fits a phone screen', async ({ page }) => {
    const noErrors = watchErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page);
    await expect(page.getByTestId('attention-row').first()).toBeVisible();
    const width = await page.evaluate(
        () => document.documentElement.scrollWidth,
    );
    expect(width).toBeLessThanOrEqual(390);
    noErrors();
});

test('the numbers page shows the send capacity of a number with campaigns', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    // Waiting for the messaging limit until tomorrow: in the send queue,
    // and the engine leaves it alone until then.
    const id = sql(`
        INSERT INTO campaigns (name, status, phone_number_id, template_name, template_language, template_params,
                               audience, total_recipients, started_at, paused_at, paused_reason, resume_at)
        VALUES ('E2E Ops limit ${TAG}', 'paused_limit', '${pn}', 'e2e_ops', 'en_US', '{}', '{"all":true}', 3, now(),
                now(), 'messaging_limit', now() + interval '1 day')
        RETURNING id;`);
    try {
        await signIn(page);
        await page.goto('/settings/phone-numbers');
        await expect(
            page
                .getByTestId('send-capacity')
                .getByTestId('send-capacity-number')
                .filter({ hasText: `+1 555 8${TAG}` }),
        ).toContainText('msg/s');
        noErrors();
    } finally {
        sql(`UPDATE campaigns SET status = 'cancelled' WHERE id = '${id}'`);
    }
});
