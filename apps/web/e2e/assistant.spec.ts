import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    expect,
    test,
    type BrowserContext,
    type Locator,
    type Page,
} from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';
import { totp } from './totp';

/**
 * The in-panel AI assistant: the platform admin chooses
 * the assistant's model (the fake provider of the E2E stack), a member asks
 * in the side panel and the assistant answers with a read tool, a write
 * tool waits on an approval card and runs only after Approve (audited via
 * the assistant), a declined one never runs, chats are kept per member and
 * the platform admin sees the usage. Runs after identity.spec.ts.
 *
 * The fake provider calls a tool for a message "fake:tool:<name> <json>"
 * and quotes the tool's answer afterwards (apps/backend/internal/modules/ai/fake.go).
 * With E2E_SHOTS=<dir> it saves light/dark, desktop/mobile screenshots.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const RUN = Date.now().toString(36);
const digits = String(Date.now() % 1_000_000).padStart(6, '0');
const MEMBER = {
    name: 'Asya Asistan',
    email: `asya+${RUN}@example.com`,
    password: 'Helpful-answers-only-47',
};
const KNOWN = `Zeynep ${RUN}`;
const CREATED = `Kişi ${RUN}`;
const DECLINED = `Reddedilen ${RUN}`;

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

/** Unfolds the last answer's steps, once they are all done. */
async function openSteps(where: Page | Locator) {
    const steps = where.getByTestId('assistant-steps').last();
    await expect(steps).toHaveAttribute('data-state', 'done');
    await steps.getByRole('button', { expanded: false }).click();
}

async function shoot(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(SHOTS, `${name}-${scheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
const errors: string[] = [];

test.beforeAll(async ({ browser }) => {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${MEMBER.email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'admin';
         INSERT INTO contacts (phone_e164, name) VALUES ('+9053277${digits}', '${KNOWN}');
         INSERT INTO tags (name) SELECT 'Örnek ' || n || ' ${RUN}' FROM generate_series(10, 21) n;
         INSERT INTO contacts (phone_e164, name) SELECT '+9053' || n || '${digits}', 'Örnek kişi ' || n || ' ${RUN}' FROM generate_series(10, 21) n;
         INSERT INTO contact_tags (contact_id, tag_id)
         SELECT c.id, t.id FROM contacts c, tags t WHERE c.name LIKE 'Örnek kişi % ${RUN}' AND t.name LIKE 'Örnek % ${RUN}'
           AND split_part(c.name, ' ', 3)::int <= split_part(t.name, ' ', 2)::int;`);
    context = await browser.newContext();
    page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`/invite?token=${token}`);
    await page.getByLabel('Your name').fill(MEMBER.name);
    await page.getByLabel('Password', { exact: true }).fill(MEMBER.password);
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
    sql(`DELETE FROM settings WHERE key = 'ai';
         DELETE FROM contacts WHERE name LIKE 'Örnek kişi % ${RUN}';
         DELETE FROM tags WHERE name LIKE '% ${RUN}';
         DELETE FROM contacts WHERE name IN ('${KNOWN}', '${CREATED}', '${DECLINED}');
         UPDATE platform_settings SET value = value - 'assistant_provider_id' - 'assistant_model' WHERE key = 'ai_platform';
         DELETE FROM platform_ai_providers WHERE kind = 'fake' AND name = 'Messora fake ${RUN}';`);
    await context?.close();
});

test.afterEach(() => {
    expect(errors, 'browser errors').toEqual([]);
});

test('the platform admin chooses the assistant model', async ({ browser }) => {
    const admin = await browser.newContext();
    const ap = await admin.newPage();
    await signInAdmin(ap);
    await ap.goto(PLATFORM.adminUrl + '/settings/ai');
    if (
        (await ap
            .getByTestId('ai-key-row')
            .filter({ hasText: 'Fake' })
            .count()) === 0
    ) {
        await ap.getByTestId('ai-key-add').click();
        const dialog = ap.getByRole('dialog');
        await dialog.getByLabel('Provider').click();
        await ap.getByRole('option', { name: 'Fake (tests)' }).click();
        await dialog.getByLabel('Name').fill(`Messora fake ${RUN}`);
        await dialog.getByLabel('API key').fill(`fake-assistant-${RUN}-key`);
        await dialog.getByRole('button', { name: 'Save' }).click();
        await expect(dialog).toHaveCount(0);
    }
    const card = ap.getByTestId('assistant-model-card');
    await card.getByLabel('Default key').click();
    await ap.getByRole('option', { name: /Fake/ }).first().click();
    await card.getByLabel('Model').click();
    await ap.getByRole('option', { name: 'fake-small' }).click();
    await card.getByRole('button', { name: 'Save' }).click();
    await expect(ap.getByText('AI settings saved.')).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await shoot(ap, 'admin-assistant-model');
    await admin.close();
    // AI on for the workspace (the switch every AI call obeys).
    sql(`INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = settings.value || '{"enabled": true}';`);
});

test('the assistant answers with a read tool in the side panel', async () => {
    await page.goto('/');
    await page.getByTestId('topbar-assistant').click();
    const sheet = page.getByTestId('assistant-sheet');
    await expect(sheet).toBeVisible();
    await expect(
        sheet.getByTestId('assistant-suggestion').first(),
    ).toBeVisible();
    await shoot(page, 'assistant-sheet-empty');
    await sheet
        .getByTestId('assistant-input')
        .fill(`fake:tool:search_contacts {"q":"${KNOWN}"}`);
    await sheet.getByTestId('assistant-send').click();
    const tool = sheet.locator(
        '[data-testid="assistant-tool"][data-tool="search_contacts"]',
    );
    const answer = sheet.getByTestId('assistant-message').last();
    await expect(answer).toContainText('Fake answer from the tools');
    await expect(answer).toContainText('search_contacts result');
    // The steps fold into one line once they are done.
    await expect(sheet.getByTestId('assistant-copy')).toBeVisible();
    await expect(tool).toHaveCount(0);
    await shoot(page, 'assistant-sheet-folded');
    await openSteps(sheet);
    await expect(tool).toHaveAttribute('data-state', 'done');
    // A step is its name and how it went: no raw data.
    await expect(tool).toContainText('Search contacts');
    await expect(tool).toContainText('1 item');
    await expect(tool.getByRole('button')).toHaveCount(0);
    await expect(tool).not.toContainText(KNOWN);
    await shoot(page, 'assistant-sheet-answer');

    // Pinned beside the page: the page is not covered, and the open chat
    // stays from page to page and after a reload.
    const heading = await page.locator('main h1').first().boundingBox();
    const panel = await sheet.boundingBox();
    expect(heading!.x + heading!.width).toBeLessThanOrEqual(panel!.x);
    await page
        .locator('[data-sidebar="sidebar"]')
        .getByRole('link', { name: 'Contacts' })
        .click();
    await expect(page).toHaveURL(/\/contacts$/);
    await expect(answer).toContainText('search_contacts result');
    await page.reload();
    await expect(answer).toContainText('search_contacts result');

    await sheet.getByTestId('assistant-close').click();
    await expect(sheet).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('topbar-assistant')).toBeVisible();
    await expect(sheet).toHaveCount(0);
});

test('a market question is answered from the market tools', async () => {
    await page.goto('/assistant');
    await expect(page.getByTestId('assistant-chat')).toBeVisible();
    await page.getByTestId('assistant-new').click();
    // The example questions fold after the first question; the member opens
    // them again, and choosing one asks it.
    const examples = page.getByTestId('assistant-examples');
    const suggestion = page
        .getByTestId('assistant-suggestion')
        .filter({ hasText: 'Which of our templates are ready to use?' });
    await expect(examples).toBeVisible();
    await expect(suggestion).toHaveCount(0);
    await examples.getByRole('button', { name: /Example questions/ }).click();
    await expect(page.getByTestId('assistant-suggestion')).toHaveCount(6);
    // What the member chose stays.
    await page.reload();
    await expect(suggestion).toBeVisible();
    await suggestion.click();
    await expect(
        page
            .getByTestId('assistant-user-message')
            .filter({ hasText: 'approved and ready to send?' }),
    ).toBeVisible();
    await expect(page.getByTestId('assistant-message')).toHaveCount(1);
    await expect(page.getByTestId('assistant-stop')).toHaveCount(0);
    // The fake model routes only "fake:tool:<name>" to a tool, not a
    // question in plain words: the market tool is asked for by name.
    const input = page.getByTestId('assistant-input');
    await input.fill('fake:tool:list_extensions {}');
    await input.press('Enter');
    const tool = page
        .locator('[data-testid="assistant-tool"][data-tool="list_extensions"]')
        .last();
    await expect(page.getByTestId('assistant-message').last()).toContainText(
        'Fake answer from the tools',
    );
    await openSteps(page);
    await expect(tool).toHaveAttribute('data-state', 'done');
    await expect(page.getByTestId('assistant-message').last()).toContainText(
        'Fake answer from the tools',
    );
});

test('a write tool runs only after approval, audited via the assistant', async () => {
    await page.goto('/assistant');
    await expect(page.getByTestId('assistant-chat')).toBeVisible();
    // The side panel's chat is in the history.
    await expect(page.getByTestId('assistant-thread-list')).toContainText(
        'fake:tool:search_contacts',
    );
    await page.getByTestId('assistant-new').click();
    const input = page.getByTestId('assistant-input');
    await input.fill(
        `fake:tool:create_contact {"phone":"+9053278${digits}","name":"${CREATED}"}`,
    );
    await input.press('Enter');
    const card = page
        .locator('[data-testid="assistant-tool"][data-tool="create_contact"]')
        .last();
    await expect(card).toHaveAttribute('data-state', 'pending');
    await expect(card.getByTestId('assistant-approval')).toBeVisible();
    // Ora's icon in the top bar says it, in the drawing and in words.
    const ora = page.getByTestId('topbar-assistant');
    await expect(ora).toHaveAttribute('data-state-ora', 'approval');
    await expect(ora).toHaveAccessibleName(
        'Ask Ora · Waiting for your approval',
    );
    // Everything it would do, by readable names.
    const facts = card.getByTestId('assistant-approval-facts');
    await expect(
        card.getByText(`Add ${CREATED} to the contacts?`),
    ).toBeVisible();
    await expect(facts).toContainText(`+9053278${digits}`);
    await expect(facts).toContainText(CREATED);
    await expect(card).not.toContainText('{');
    // A card waiting for approval ends the message: no "Thinking…" under it.
    await expect(
        page.getByTestId('assistant-chat').getByText('Thinking…'),
    ).toHaveCount(0);
    expect(sql(`SELECT count(*) FROM contacts WHERE name = '${CREATED}'`)).toBe(
        '0',
    );
    await shoot(page, 'assistant-page-approval');

    await card.getByTestId('assistant-approve').click();
    await expect(ora).not.toHaveAttribute('data-state-ora', 'approval');
    await expect(card).toHaveAttribute('data-state', 'done');
    await expect(page.getByTestId('assistant-message').last()).toContainText(
        'create_contact',
    );
    expect(sql(`SELECT count(*) FROM contacts WHERE name = '${CREATED}'`)).toBe(
        '1',
    );
    expect(
        Number(
            sql(`SELECT count(*) FROM audit_logs WHERE via = 'assistant' AND action IN ('contact.create', 'assistant.tool_call')
                 AND occurred_at > now() - interval '10 minutes'`),
        ),
    ).toBeGreaterThanOrEqual(2);
    await shoot(page, 'assistant-page-approved');

    // A reload keeps the open chat, by its address.
    await expect(page).toHaveURL(/[?&]chat=/);
    await page.reload();
    await expect(card).toHaveAttribute('data-state', 'done');
    await expect(input).toBeEnabled();

    // Declined: nothing runs.
    await input.fill(
        `fake:tool:create_contact {"phone":"+9053279${digits}","name":"${DECLINED}"}`,
    );
    await input.press('Enter');
    const next = page
        .locator('[data-testid="assistant-tool"][data-tool="create_contact"]')
        .last();
    await expect(next).toHaveAttribute('data-state', 'pending');
    // The shortcut belongs to the message box while something stands in it.
    await input.fill('not yet');
    await input.press('Control+Backspace');
    await expect(input).toHaveValue('not ');
    await expect(next).toHaveAttribute('data-state', 'pending');
    await input.fill('');
    await input.press('Control+Backspace');
    await expect(next).toHaveAttribute('data-state', 'denied');
    await expect(next).toContainText(
        `${DECLINED} was not added to the contacts`,
    );
    await expect(next).toContainText('You declined');
    expect(
        sql(`SELECT count(*) FROM contacts WHERE name = '${DECLINED}'`),
    ).toBe('0');

    // The audit log page says it was the assistant.
    await page.goto('/settings/audit-log');
    await expect(page.getByTestId('audit-via-assistant').first()).toBeVisible();
});

/** The member's language; an open session may keep the old one a moment. */
async function speak(locale: string) {
    sql(
        `UPDATE users SET locale = '${locale}' WHERE email = '${MEMBER.email}'`,
    );
    await expect(async () => {
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('lang', locale, {
            timeout: 1000,
        });
    }).toPass();
}

test('a chat gets a name, an icon and a colour', async () => {
    await page.goto('/assistant');
    await page.getByTestId('assistant-new').click();
    await page.getByTestId('assistant-input').fill(`Orders of ${RUN}`);
    await page.getByTestId('assistant-input').press('Enter');
    const row = page
        .getByTestId('assistant-thread-list')
        .getByRole('listitem')
        .filter({ has: page.locator('[aria-current]') });
    // Ora chose after the first answer, and nobody paid for it.
    await expect(row.locator('[data-icon]')).toHaveAttribute(
        'data-icon',
        'bag',
    );
    const look = () =>
        sql(`SELECT coalesce(icon, '-') || ' ' || coalesce(color, '-') || ' ' || (look->>'icon') || ' ' || title
             FROM assistant_threads WHERE title LIKE '%${RUN}%' OR title = 'Supplier offer' ORDER BY created_at DESC LIMIT 1`);
    expect(look()).toBe(`- - bag Orders of ${RUN}`);
    const usage = `SELECT credits = 0 FROM ai_usage WHERE purpose = 'assistant' ORDER BY id DESC LIMIT 1`;
    expect(sql(usage)).toBe('t');

    await page
        .getByTestId('assistant-chat')
        .getByRole('button', { name: 'Edit name, icon and colour' })
        .click();
    const dialog = page.getByTestId('assistant-edit');
    const names = dialog.getByTestId('assistant-edit-names');
    await expect(names.getByRole('button')).toHaveCount(4);
    await names.getByRole('button', { name: 'Supplier offer' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue(
        'Supplier offer',
    );
    await shoot(page, 'assistant-edit');
    await dialog.getByRole('radio', { name: 'Star' }).click();
    await dialog.getByTestId('assistant-edit-own').click();
    const own = dialog.getByTestId('assistant-edit-color');
    await own.getByRole('textbox', { name: 'Hex code' }).fill('#12');
    await expect(own).toContainText('Write six digits');
    await own.getByRole('textbox', { name: 'Hex code' }).fill('#8A5A2B');
    await own.getByRole('slider', { name: 'Hue' }).focus();
    await shoot(page, 'assistant-edit-color');
    await page.keyboard.press('Control+Enter');
    await expect(dialog).toHaveCount(0);
    await expect(row.locator('[data-icon]')).toHaveAttribute(
        'data-icon',
        'star',
    );
    expect(look()).toBe('star #8a5a2b bag Supplier offer');

    // Given back to Ora; the last own colour is remembered.
    await row.hover();
    await row.getByRole('button', { name: /^Actions/ }).click();
    await page
        .getByRole('menuitem', { name: 'Edit name, icon and colour' })
        .click();
    await dialog.getByTestId('assistant-edit-own').click();
    await expect(dialog.getByRole('button', { name: '#8A5A2B' })).toBeVisible();
    await dialog.getByTestId('assistant-edit-auto').click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(row.locator('[data-icon]')).toHaveAttribute(
        'data-icon',
        'bag',
    );

    // New ideas are paid for; a chat goes only with its own button.
    const calls = `SELECT count(*) FROM ai_usage WHERE purpose = 'assistant'`;
    const before = Number(sql(calls));
    await page
        .getByTestId('assistant-chat')
        .getByRole('button', { name: 'Edit name, icon and colour' })
        .click();
    await dialog.getByTestId('assistant-edit-again').click();
    await expect.poll(() => Number(sql(calls))).toBe(before + 1);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await row.hover();
    await row.getByRole('button', { name: /^Actions/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const gone = page.getByTestId('assistant-delete');
    await shoot(page, 'assistant-delete');
    await page.keyboard.press('Escape');
    await expect(gone).toHaveCount(0);
    await expect(row).toHaveCount(1);
    await row.hover();
    await row.getByRole('button', { name: /^Actions/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await gone.getByRole('button', { name: 'Delete' }).click();
    await expect(
        page
            .getByTestId('assistant-thread-list')
            .getByText('Supplier offer', { exact: true }),
    ).toHaveCount(0);
});

test('a campaign shows its figures, and its shortcut asks twice', async () => {
    const id = sql(`INSERT INTO assistant_threads (user_id, title)
        VALUES ((SELECT id FROM users WHERE email = '${MEMBER.email}'), 'New year ${RUN}') RETURNING id`);
    sql(`INSERT INTO assistant_messages (thread_id, role, parts) VALUES ('${id}', 'user', '[{"type":"text","text":"Schedule the new year campaign"}]');
         INSERT INTO assistant_messages (thread_id, role, status, parts, created_at) VALUES ('${id}', 'assistant', 'pending_approval',
            '[{"type":"tool","step":0,"id":"c9","name":"schedule_campaign","write":true,"state":"pending",
               "args":{"campaignId":"11111111-1111-4111-8111-111111111111","scheduled_at":"2027-01-03T07:00:00Z"},
               "records":[{"id":"11111111-1111-4111-8111-111111111111","name":"New year offer"}],
               "people":{"count":1250},"cost":{"amount":"1875.00","currency":"TRY","unpriced":0}}]', now() + interval '1 second')`);
    await page.goto(`/assistant?chat=${id}`);
    const card = page.locator(
        '[data-testid="assistant-tool"][data-tool="schedule_campaign"]',
    );
    await expect(card).toContainText('Send New year offer?');
    const figures = card.getByTestId('assistant-approval-campaign');
    await expect(figures).toContainText('1,250');
    await expect(figures).toContainText('1,875');
    await expect(card.getByTestId('assistant-approval-effect')).toContainText(
        'Sent messages cannot be taken back.',
    );
    await shoot(page, 'assistant-campaign');
    const approve = card.getByTestId('assistant-approve');
    await expect(approve).toContainText('Approve and schedule');
    await page.getByTestId('assistant-input').press('Control+Enter');
    await expect(approve).toContainText('Press again to approve');
    await shoot(page, 'assistant-campaign-again');
    // It goes back by itself, and nothing ran.
    await expect(approve).toContainText('Approve and schedule');
    await expect(card).toHaveAttribute('data-state', 'pending');
    if (SHOTS) {
        await speak('tr');
        await page.setViewportSize({ width: 360, height: 780 });
        await shoot(page, 'assistant-campaign-mobile-tr');
        await page.setViewportSize({ width: 1280, height: 800 });
        await speak('en');
    }
    await card.getByTestId('assistant-deny').click();
    await expect(card).toHaveAttribute('data-state', 'denied');
    await expect(card).toContainText('New year offer was not sent');
});

/** Forgets the runs of the last minute: a member may ask ten. */
function calm() {
    execFileSync(
        'docker',
        [
            'compose',
            '-p',
            PROJECT,
            'exec',
            '-T',
            'redis',
            'sh',
            '-c',
            `export REDISCLI_AUTH="$(sed -n 's/^requirepass //p' /usr/local/etc/redis/redis.conf)"
             redis-cli --scan --pattern '*rl:assistant:*' | xargs -r redis-cli del`,
        ],
        { cwd: '../..' },
    );
}

/** Asks the fake model for a tool and waits for its answer. */
async function call(tool: string, args: unknown) {
    const input = page.getByTestId('assistant-input');
    await expect(input).toBeEnabled();
    await expect(page.getByTestId('assistant-stop')).toHaveCount(0);
    await input.fill(`fake:tool:${tool} ${JSON.stringify(args)}`);
    await input.press('Enter');
    await expect(
        page
            .getByTestId('assistant-user-message')
            .filter({ hasText: `fake:tool:${tool}` })
            .last(),
    ).toBeVisible();
    await expect(page.getByTestId('assistant-send')).toBeVisible();
}

test('a chart and a table are filled from a tool of the chat', async () => {
    calm();
    await page.goto('/assistant');
    await page.getByTestId('assistant-new').click();
    await call('list_tags', {});
    await call('show_chart', {
        type: 'bar',
        title: 'Contacts per tag',
        description: 'The tags most contacts have.',
        sources: [{ tool: 'list_tags' }],
        category: 'name',
        series: [{ label: 'Contacts', field: 'contact_count' }],
        sort: 'desc',
        limit: 6,
    });
    const chart = page.getByTestId('assistant-chart').last();
    await expect(chart).toContainText('Contacts per tag');
    await expect(chart.locator('svg.recharts-surface').first()).toBeVisible();
    // The value under the pointer.
    await chart.locator('.recharts-bar-rectangle').first().hover();
    await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText(
        `Örnek 21 ${RUN}`,
    );
    await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText(
        '12',
    );
    await shoot(page, 'assistant-chart');
    await chart.getByRole('button', { name: 'Show as a table' }).click();
    await expect(
        chart.getByRole('row', { name: `Örnek 21 ${RUN} 12` }),
    ).toBeVisible();

    await call('show_table', {
        title: 'Tags',
        sources: [{ tool: 'list_tags' }],
        columns: [
            { label: 'Tag', field: 'name', kind: 'text' },
            { label: 'Contacts', field: 'contact_count', kind: 'number' },
        ],
    });
    const table = page.getByTestId('assistant-table-card').last();
    const rows = table.getByTestId('assistant-table-row');
    await expect(rows).toHaveCount(10);
    // Sorted with the keyboard, said to screen readers.
    const head = table.getByRole('columnheader', { name: 'Contacts' });
    await head.getByRole('button').focus();
    await page.keyboard.press('Enter');
    await expect(head).toHaveAttribute('aria-sort', 'ascending');
    await page.keyboard.press('Enter');
    await expect(head).toHaveAttribute('aria-sort', 'descending');
    await expect(rows.first()).toContainText(`Örnek 21 ${RUN}`);
    await table.getByRole('searchbox').fill(`örnek 15 ${RUN}`);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('6');
    await table.getByRole('searchbox').fill('');
    await shoot(page, 'assistant-table');

    // A field that is not there draws nothing.
    await call('show_chart', {
        type: 'bar',
        title: 'Invented',
        sources: [{ tool: 'list_tags' }],
        category: 'name',
        series: [{ label: 'X', field: 'revenue' }],
    });
    await expect(page.getByTestId('assistant-message').last()).toContainText(
        'UNKNOWN_FIELD',
    );
    await expect(
        page.getByTestId('assistant-chart').filter({ hasText: 'Invented' }),
    ).toHaveCount(0);
});

test('a question is answered, locked and kept; writing on closes one', async () => {
    calm();
    const ask = (kind: string, other = false) =>
        call('ask_member', {
            kind,
            question: 'Which list should I use?',
            options: [
                {
                    label: 'All customers',
                    description: 'Everyone with consent',
                },
                { label: 'VIP customers' },
                { label: 'New customers' },
            ],
            allow_other: other,
        });
    const last = page.getByTestId('assistant-question').last();
    const said = page.getByTestId('assistant-user-message').last();

    // One of a few, with the keyboard.
    await ask('single', true);
    await expect(last).toHaveAttribute('data-state', 'open');
    await expect(
        last.getByRole('radiogroup', { name: 'Which list should I use?' }),
    ).toBeVisible();
    await expect(last.getByRole('button', { name: 'Answer' })).toBeDisabled();
    await last.getByRole('radio', { name: 'All customers' }).focus();
    await page.keyboard.press('Space');
    // Held as a person does: the group moves with the key down.
    await page.keyboard.press('ArrowDown', { delay: 100 });
    await expect(
        last.getByRole('radio', { name: 'VIP customers' }),
    ).toBeChecked();
    await shoot(page, 'assistant-question');
    await page.keyboard.press('Control+Enter');
    await expect(said).toHaveText('VIP customers');
    await expect(last).toHaveAttribute('data-state', 'answered');
    await page.reload();
    await expect(last).toHaveAttribute('data-state', 'answered');
    await expect(last.getByRole('radio')).toHaveCount(0);

    // Any number.
    await ask('multiple');
    await last.getByRole('checkbox', { name: 'All customers' }).check();
    await last.getByRole('checkbox', { name: 'New customers' }).check();
    await last.getByRole('button', { name: 'Answer' }).click();
    await expect(said).toHaveText('All customers, New customers');

    // Buttons, ignored: the next message closes the question.
    await ask('buttons');
    await expect(
        last.getByRole('button', { name: 'VIP customers' }),
    ).toBeEnabled();
    await page.getByTestId('assistant-input').fill('Never mind');
    await page.getByTestId('assistant-input').press('Enter');
    await expect(last).toHaveAttribute('data-state', 'closed');
    await expect(last.getByRole('button')).toHaveCount(0);
});

test('narrow and dark: charts, tables and questions fit', async () => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.reload();
    const chart = page.getByTestId('assistant-chart').first();
    const table = page.getByTestId('assistant-table-card').first();
    const question = page.getByTestId('assistant-question').first();
    for (const [name, part] of [
        ['chart', chart],
        ['table', table],
        ['question', question],
    ] as const) {
        await part.scrollIntoViewIfNeeded();
        await expect(part).toBeVisible();
        const box = await part.boundingBox();
        expect(box!.x, name).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, name).toBeLessThanOrEqual(360);
        await shoot(page, `assistant-${name}-mobile`);
        await page.emulateMedia({ colorScheme: 'dark' });
    }
    // The chart's numbers are a table for screen readers too.
    await expect(
        table.getByRole('region', { name: 'Tags' }).getByRole('table'),
    ).toBeVisible();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 1280, height: 800 });
});

test('mobile: the side panel fills the screen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/assistant');
    await expect(page.getByTestId('assistant-chat')).toBeVisible();
    await shoot(page, 'assistant-page-mobile');
    await page.goto('/');
    await page.getByTestId('topbar-assistant').click();
    const sheet = page.getByTestId('assistant-sheet');
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(380);
    await shoot(page, 'assistant-sheet-mobile');
    await page.setViewportSize({ width: 1280, height: 800 });
});

/** A one-page PDF that says what it is told. */
function pdf(text: string): Buffer {
    const stream = `BT /F1 14 Tf 60 760 Td (${text}) Tj ET`;
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];
    let out = '%PDF-1.4\n';
    const at = objects.map((o, i) => {
        const offset = out.length;
        out += `${i + 1} 0 obj\n${o}\nendobj\n`;
        return offset;
    });
    const xref = out.length;
    out += `xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at
        .map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)
        .join('')}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\n`;
    return Buffer.from(`${out}startxref\n${xref}\n%%EOF\n`, 'latin1');
}

/** Gives files to the chat as dropping or pasting them does. */
async function give(
    kind: 'drop' | 'paste',
    files: { name: string; type: string; body: Buffer }[],
) {
    const data = await page.evaluateHandle(
        (list) => {
            const dt = new DataTransfer();
            for (const f of list)
                dt.items.add(
                    new File(
                        [Uint8Array.from(atob(f.body), (c) => c.charCodeAt(0))],
                        f.name,
                        { type: f.type },
                    ),
                );
            return dt;
        },
        files.map((f) => ({ ...f, body: f.body.toString('base64') })),
    );
    if (kind === 'drop') {
        const chat = page.getByTestId('assistant-chat');
        await chat.dispatchEvent('dragenter', { dataTransfer: data });
        await expect(page.getByTestId('assistant-drop')).toBeVisible();
        await shoot(page, 'assistant-drop');
        await chat.dispatchEvent('drop', { dataTransfer: data });
        await expect(page.getByTestId('assistant-drop')).toHaveCount(0);
        return;
    }
    await page.getByTestId('assistant-input').evaluate(
        (el, clipboardData) =>
            el.dispatchEvent(
                new ClipboardEvent('paste', {
                    clipboardData,
                    bubbles: true,
                    cancelable: true,
                }),
            ),
        data,
    );
}

test('files are dropped, pasted and chosen, read and sent', async () => {
    calm();
    await page.goto('/assistant');
    await page.getByTestId('assistant-new').click();
    await expect(page.getByTestId('assistant-attach')).toBeVisible();
    const waiting = page.getByTestId('assistant-given-files').locator('li');
    await give('drop', [
        {
            name: 'siparisler.csv',
            type: 'text/csv',
            body: Buffer.from(
                'Ürün,Adet,Tutar\nKahve,12,1440\nÇay,8,640\n',
                'utf8',
            ),
        },
        {
            name: 'teklif.pdf',
            type: 'application/pdf',
            body: pdf('Sample offer, valid until March'),
        },
        {
            name: 'bozuk.pdf',
            type: 'application/pdf',
            body: Buffer.from('%PDF-1.4 nothing more'),
        },
    ]);
    await expect(waiting).toHaveCount(3);
    await give('paste', [
        {
            name: 'image.png',
            type: 'image/png',
            body: await page
                .locator('[data-sidebar="sidebar"]')
                .first()
                .screenshot(),
        },
    ]);
    await expect(waiting).toHaveCount(4);
    for (const i of [0, 1, 3])
        await expect(waiting.nth(i)).toHaveAttribute('data-status', 'ready');
    // A damaged one says so and can be taken out.
    await expect(waiting.nth(2)).toHaveAttribute('data-status', 'failed');
    await expect(waiting.nth(2)).toContainText('The file is damaged');
    await shoot(page, 'assistant-files');
    // The picture opens large; it can be taken out there too.
    await page.getByRole('button', { name: /^Enlarge / }).click();
    const viewer = page.getByTestId('assistant-image-viewer');
    await expect(viewer).toContainText('PNG');
    await shoot(page, 'assistant-image');
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await page.getByRole('button', { name: 'Remove bozuk.pdf' }).click();
    await expect(waiting).toHaveCount(3);

    // Files alone are a message.
    await page.getByTestId('assistant-send').click();
    await expect(waiting).toHaveCount(0);
    const sent = page.getByTestId('assistant-sent-files').last();
    await expect(sent.locator('li')).toHaveCount(3);
    await expect(page.getByTestId('assistant-message')).toHaveCount(1);
    await expect(page.getByTestId('assistant-stop')).toHaveCount(0);

    // Kept with the chat; the member's own picture is shown.
    await page.reload();
    await expect(sent).toContainText('siparisler.csv');
    await expect
        .poll(() =>
            sent
                .locator('img')
                .evaluate((el) => (el as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);
    await shoot(page, 'assistant-files-sent');

    // Nobody else opens it, signed in or not.
    const href = await sent.locator('a').first().getAttribute('href');
    const stranger = await context.browser()!.newContext();
    const refused = await stranger.request.get(
        new URL(href!, page.url()).href,
        {
            maxRedirects: 0,
        },
    );
    expect(refused.status()).not.toBe(200);
    await stranger.close();
});

test('an Excel and a PDF file are prepared and downloaded', async () => {
    calm();
    for (const format of ['xlsx', 'pdf']) {
        await call('prepare_file', {
            format,
            title: 'Contact list',
            description: 'Contacts added this month',
            tool: 'search_contacts',
            columns: [
                { label: 'Name', field: 'name', kind: 'text', total: 'count' },
                { label: 'Phone', field: 'phone', kind: 'text' },
                { label: 'Added', field: 'created_at', kind: 'date' },
            ],
        });
        const card = page.getByTestId('assistant-file').last();
        await expect(card).toHaveAttribute('data-status', 'ready');
        await expect(card).toContainText('contact-list-');
        const waits = page.waitForEvent('download');
        await card.getByTestId('assistant-download').click();
        const file = await waits;
        expect(file.suggestedFilename()).toMatch(
            new RegExp(`^contact-list-.*\\.${format}$`),
        );
        const head = readFileSync(await file.path()).subarray(0, 4);
        expect(head.toString('latin1')).toBe(
            format === 'pdf' ? '%PDF' : 'PK\x03\x04',
        );
        if (SHOTS) await file.saveAs(join(SHOTS, `contact-list.${format}`));
    }
    await shoot(page, 'assistant-prepared');
    // A narrow screen: the cards stay inside it.
    await page.setViewportSize({ width: 360, height: 780 });
    for (const part of ['assistant-file', 'assistant-sent-files']) {
        const box = await page.getByTestId(part).first().boundingBox();
        expect(box!.x, part).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, part).toBeLessThanOrEqual(360);
    }
    await page.getByTestId('assistant-sent-files').scrollIntoViewIfNeeded();
    await shoot(page, 'assistant-files-mobile');
    await page.getByTestId('assistant-file').last().scrollIntoViewIfNeeded();
    await shoot(page, 'assistant-prepared-mobile');
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(
        Number(
            sql(`SELECT count(*) FROM audit_logs WHERE action IN ('assistant.file_export', 'assistant.file_download')
                 AND occurred_at > now() - interval '10 minutes'`),
        ),
    ).toBeGreaterThanOrEqual(4);
});

test('feedback is asked in the chat after a finished piece of work', async () => {
    calm();
    const modelCalls = () => sql('SELECT count(*) FROM ai_usage');
    sql(`INSERT INTO platform_settings (key, value) VALUES ('feedback', '{"enabled": true, "general": {"enabled": true}}')
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
         UPDATE users SET created_at = now() - interval '30 days' WHERE email = '${MEMBER.email}';`);
    try {
        // The API keeps the engine's settings for 15 seconds.
        await expect(async () => {
            await page.goto('/assistant');
            await page.getByTestId('help-menu').click();
            await expect(page.getByTestId('feedback-forms-open')).toBeVisible({
                timeout: 3_000,
            });
        }).toPass({ timeout: 40_000 });
        await page.keyboard.press('Escape');
        const chat = page.getByTestId('assistant-chat');
        const invite = page.getByTestId('feedback-invite');
        await expect(chat.getByTestId('assistant-input')).toBeEnabled();
        await call('search_contacts', { q: KNOWN });
        await expect(
            chat.getByTestId('assistant-message').last(),
        ).toContainText('search_contacts result');
        const before = modelCalls();
        // In the chat, not over the page.
        await expect(chat.getByTestId('feedback-invite')).toBeVisible();
        await expect(invite).toHaveCount(1);
        expect(modelCalls(), 'the card asks no model').toBe(before);
        await shoot(page, 'assistant-feedback');
        await page.setViewportSize({ width: 390, height: 844 });
        await invite.scrollIntoViewIfNeeded();
        await shoot(page, 'assistant-feedback-mobile');
        await page.setViewportSize({ width: 1280, height: 800 });
        await invite.getByTestId('feedback-answer').click();
        await expect(page.getByTestId('feedback-form')).toBeVisible();
        await page.getByTestId('feedback-close').click();
        // Asked once: the next piece of work brings no second card.
        await call('search_contacts', { q: KNOWN });
        await page.waitForTimeout(2_000);
        await expect(invite).toHaveCount(0);
    } finally {
        sql(`DELETE FROM platform_settings WHERE key = 'feedback'`);
    }
});

test('the platform admin sees the assistant usage', async ({ browser }) => {
    const admin = await browser.newContext();
    const ap = await admin.newPage();
    await signInAdmin(ap);
    await ap.goto(PLATFORM.adminUrl + '/assistant-usage');
    const row = ap.getByTestId('assistant-usage-row').first();
    await expect(row).toBeVisible();
    await expect(row).not.toContainText('fake:tool');
    await shoot(ap, 'admin-assistant-usage');
    await admin.close();
});

test('the start of a chat shows what waits and the chats by day', async () => {
    const user = `(SELECT id FROM users WHERE email = '${MEMBER.email}')`;
    const chat = (title: string, age: string) =>
        sql(`INSERT INTO assistant_threads (user_id, title, created_at, updated_at, last_message_at)
             VALUES (${user}, '${title}', now() - interval '${age}', now() - interval '${age}', now() - interval '${age}') RETURNING id`);
    const waits = chat(`Ayşe Örnek ${RUN}`, '0 minutes');
    chat(`Kargo ${RUN}`, '26 hours');
    chat(`İade ${RUN}`, '12 days');
    sql(`INSERT INTO assistant_messages (thread_id, role, status, parts) VALUES ('${waits}', 'assistant', 'pending_approval',
            '[{"type":"tool","step":0,"id":"c1","name":"create_contact","write":true,"state":"pending","args":{"name":"Ayşe Örnek"}}]');
         WITH r AS (INSERT INTO assistant_routines (user_id, kind, days, at_minute, timezone, next_run_at)
             VALUES (${user}, 'summary', 127, 480, 'Europe/Istanbul', now() + interval '1 day') RETURNING id)
         INSERT INTO assistant_routine_runs (routine_id, due_at, status, started_at, finished_at, result)
         SELECT id, now() - interval '1 hour', 'done', now() - interval '1 hour', now() - interval '1 hour',
             '{"from":"2027-01-01T18:00:00Z","to":"2027-01-02T05:00:00Z","items":[{"key":"ai_replies","count":42},{"key":"handovers","count":3},{"key":"unanswered","count":2},{"key":"waiting","count":1}]}' FROM r;`);
    await page.goto('/assistant');
    await page.getByTestId('assistant-new').click();
    const open = page.getByTestId('assistant-start-waiting');
    await expect(open.locator('[data-kind="approval"]')).toContainText(
        'Add a contact: Ayşe Örnek',
    );
    const night = page.getByTestId('assistant-start-night');
    await expect(night).toContainText('42');
    await expect(
        night.getByRole('link', { name: 'Open the summary' }),
    ).toHaveAttribute('href', /\/assistant\/routines\?run=/);
    const list = page.getByTestId('assistant-thread-list');
    for (const day of ['Today', 'Yesterday', 'Earlier'])
        await expect(list.getByRole('region', { name: day })).toBeVisible();
    await expect(
        list
            .getByRole('region', { name: 'Today' })
            .getByRole('button', { name: `Ayşe Örnek ${RUN} Waits for you` }),
    ).toBeVisible();
    await shoot(page, 'assistant-start');
    // The menu and the list touch, and the menu's words stay in place.
    const menu = page.locator('[data-slot="sidebar-container"]').first();
    const link = menu.getByRole('link', { name: 'Contacts' });
    const [m, l, x] = await Promise.all([
        menu.boundingBox(),
        page.getByTestId('assistant-chat').boundingBox(),
        link.boundingBox(),
    ]);
    expect(Math.abs(m!.x + m!.width - l!.x)).toBeLessThanOrEqual(1);
    expect(Math.round(l!.x + l!.width)).toBe(1280);
    expect(Math.round(l!.y + l!.height)).toBe(800);

    await open.locator('[data-kind="approval"]').click();
    await expect(page.getByTestId('assistant-approval')).toBeVisible();
    await expect(page.getByTestId('nav-ora-state')).toHaveText('To approve');
    await link.click();
    await expect(page).toHaveURL(/\/contacts$/);
    const beside = await link.boundingBox();
    expect(Math.round(beside!.x)).toBe(Math.round(x!.x));

    // The side panel: one menu with a search, and the recent chats.
    await page.getByTestId('topbar-assistant').click();
    const sheet = page.getByTestId('assistant-sheet');
    await sheet.getByTestId('assistant-threads').click();
    const chats = page.getByRole('dialog', { name: 'Chats' });
    await shoot(page, 'assistant-chats');
    await chats.getByRole('searchbox').fill('kargo');
    await expect(chats.getByRole('listitem')).toHaveCount(1);
    await chats.getByRole('button', { name: 'New chat' }).click();
    await expect(sheet.getByTestId('assistant-start-recent')).toContainText(
        `Ayşe Örnek ${RUN}`,
    );
    // Read from its top, however long it is.
    await expect(
        sheet.getByTestId('assistant-start').getByRole('heading').first(),
    ).toBeInViewport();
    const [body, box] = await Promise.all([
        sheet.getByTestId('assistant-start').boundingBox(),
        sheet.getByTestId('assistant-input').boundingBox(),
    ]);
    expect(box!.y - body!.y - body!.height).toBeLessThan(40);
    await shoot(page, 'assistant-sheet-start');
    await sheet.getByTestId('assistant-close').click();

    // 360 pixels, in German: nothing is wider than the screen.
    sql(`UPDATE users SET locale = 'de' WHERE email = '${MEMBER.email}'`);
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/assistant');
    await expect(page.getByTestId('assistant-start')).toBeVisible();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    await expect(
        page.getByTestId('assistant-start').getByRole('heading').first(),
    ).toBeInViewport();
    await shoot(page, 'assistant-start-mobile');
    await page.setViewportSize({ width: 1280, height: 800 });
    if (SHOTS) {
        sql(`UPDATE users SET locale = 'tr' WHERE email = '${MEMBER.email}'`);
        await page.setViewportSize({ width: 1440, height: 900 });
        await expect(async () => {
            await page.goto('/assistant');
            await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
        }).toPass();
        await expect(page.getByTestId('assistant-start')).toBeVisible();
        await shoot(page, 'assistant-start-tr');
        await page.setViewportSize({ width: 1280, height: 800 });
    }
    sql(`UPDATE users SET locale = 'en' WHERE email = '${MEMBER.email}'`);
});
