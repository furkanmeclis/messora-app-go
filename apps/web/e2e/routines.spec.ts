import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { dropFakePlatformAI, useFakePlatformAI } from './platform-ai';
import { totp } from './totp';

/**
 * What Ora does by itself (docs/ASSISTANT.md "Ora's own work"): a summary
 * whose figures lead to their lists, a job whose change waits for approval,
 * the memory and the greeting, and a suggestion for an AI profile that a
 * person applies and takes back. The worker really runs them, with the fake
 * provider; the customers of an invented shop are seeded in the database.
 * With E2E_SHOTS=<dir> it saves screenshots.
 */
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS ?? '';
const RUN = Date.now().toString(36);
const digits = String(Date.now() % 1_000_000).padStart(6, '0');
const PASSWORD = 'While-you-are-asleep-58';
const PROVIDER = `Fake routines ${RUN}`;
const PROFILE = `Shop ${RUN}`;
const EMAIL = `derya+${RUN}@example.com`;
const PROMPT = 'You answer the customers of a shop.';
const ADDITION = 'Say that we accept 3 instalments.';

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

async function shot(name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

test.beforeAll(async ({ browser }) => {
    await useFakePlatformAI(browser, PROVIDER);
    sql(`INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = settings.value || '{"enabled": true}';
         INSERT INTO extension_installations (extension_key, version, language)
         SELECT key, version, 'en' FROM extension_versions WHERE key IN ('ai-agents', 'ai-knowledge') AND state = 'live'
         ON CONFLICT DO NOTHING;
         WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                    VALUES ('Routines ${RUN}', '7${digits}1', '\\x00', 'disabled') RETURNING id)
         INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
         SELECT id, '7${digits}2', '+1 555 78${digits.slice(0, 2)} ${digits.slice(2)}', 'Routines ${RUN}' FROM a;
         INSERT INTO ai_profiles (name, system_prompt) VALUES ('${PROFILE}', '${PROMPT}');`);
    for (let i = 0; i < 2; i++)
        sql(`WITH x AS (SELECT n.id AS phone, p.id AS profile FROM phone_numbers n, ai_profiles p
                        WHERE n.verified_name = 'Routines ${RUN}' AND p.name = '${PROFILE}'),
                  c AS (INSERT INTO contacts (phone_e164, profile_name)
                        VALUES ('+90555' || lpad((random() * 9999999)::int::text, 7, '0'), 'Customer') RETURNING id),
                  v AS (INSERT INTO conversations (contact_id, phone_number_id, last_message_at, last_inbound_at, waiting_since)
                        SELECT c.id, x.phone, now(), now(), now() - interval '2 hours' FROM c, x RETURNING id)
             INSERT INTO knowledge_questions (conversation_id, profile_id, question, norm)
             SELECT v.id, x.profile, 'Do you take instalments ${RUN}?', 'do you take instalments ${RUN}' FROM v, x;`);
    sql(`INSERT INTO ai_profile_suggestions (profile_id, topic_id, addition)
         SELECT p.id, (SELECT topic_id FROM knowledge_questions WHERE norm = 'do you take instalments ${RUN}' LIMIT 1), '${ADDITION}'
         FROM ai_profiles p WHERE p.name = '${PROFILE}';`);
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${EMAIL}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = 'admin';`);
    context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        deviceScaleFactor: SHOTS ? 2 : 1,
    });
    page = await context.newPage();
    await page.goto(`/invite?token=${token}`);
    await page.getByLabel('Your name').fill('Derya Örnek');
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Join' }).click();
    await page.getByRole('button', { name: 'Set up now' }).click();
    const secret = (await page.locator('code.break-all').innerText()).trim();
    await page.getByLabel('Code from the app').fill(totp(secret));
    await page.getByRole('button', { name: 'Turn on' }).click();
    await page.getByRole('button', { name: 'I saved them' }).click();
});

test.afterAll(async () => {
    sql(`DELETE FROM users WHERE email = '${EMAIL}';
         DELETE FROM conversations WHERE phone_number_id IN (SELECT id FROM phone_numbers WHERE verified_name = 'Routines ${RUN}');
         DELETE FROM ai_profiles WHERE name = '${PROFILE}';
         ${dropFakePlatformAI(PROVIDER)}
         DELETE FROM settings WHERE key = 'ai';`);
    await context?.close();
});

const card = (kind: string) =>
    page.locator(`[data-testid="routine"][data-kind="${kind}"]`);

test('a summary is added, runs and leads to its lists', async () => {
    await page.goto('/assistant');
    await page.getByRole('link', { name: 'Ora’s own work' }).click();
    await expect(page.getByTestId('routines-empty')).toBeVisible();
    await shot('routines-empty');
    await page.getByTestId('routine-add-summary').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('routine-cost')).toContainText(
        /About .* Ora credits each time/,
    );
    // Without a day nothing is added.
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
        await dialog.getByRole('button', { name: d }).click();
    await dialog.getByRole('button', { name: 'Add' }).click();
    await expect(dialog.getByText('Choose at least one day.')).toBeVisible();
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
        await dialog.getByRole('button', { name: d }).click();
    await shot('routine-form');
    await dialog.getByRole('button', { name: 'Add' }).click();
    await expect(card('summary')).toContainText('Weekdays at 09:00');
    await expect(card('summary')).toContainText('Time zone:');
    await expect(page.getByTestId('routine-add-summary')).toHaveCount(0);
    await card('summary').getByRole('button', { name: 'Run now' }).click();
    await expect(card('summary').getByTestId('routine-run')).toHaveAttribute(
        'data-status',
        'done',
        { timeout: 40_000 },
    );
    await card('summary')
        .getByRole('button', { name: 'Open the summary' })
        .click();
    const waiting = Number(
        sql(`SELECT count(*) FROM conversations c JOIN phone_numbers n ON n.id = c.phone_number_id
             WHERE c.status = 'open' AND c.waiting_since IS NOT NULL AND NOT n.notification_only`),
    );
    await expect(page.getByTestId('summary-waiting')).toContainText(
        String(waiting),
    );
    await expect(page.getByTestId('night-summary')).toContainText(
        `Do you take instalments ${RUN}?`,
    );
    // The first summary has nothing to be compared with.
    await expect(page.getByText(/Since (yesterday|the last one)/)).toHaveCount(
        0,
    );
    await shot('summary-first');
    await page.getByTestId('summary-waiting').click();
    await expect(page).toHaveURL(/\/inbox\?waiting=1/);
});

test('a summary is compared with those before it and leads to an answer', async () => {
    // Six summaries before, a day apart; the last one had one customer less.
    const waiting = Number(
        sql(`SELECT count(*) FROM conversations c JOIN phone_numbers n ON n.id = c.phone_number_id
             WHERE c.status = 'open' AND c.waiting_since IS NOT NULL AND NOT n.notification_only`),
    );
    sql(`INSERT INTO assistant_routine_runs (routine_id, due_at, status, result, finished_at)
         SELECT r.routine_id, r.due_at - i * interval '1 day', 'done', jsonb_build_object(
             'from', r.due_at - (i + 1) * interval '1 day', 'to', r.due_at - i * interval '1 day',
             'items', jsonb_build_array(jsonb_build_object('key', 'waiting', 'count', ${waiting} - 2 + i, 'link', '/inbox?waiting=1')),
             'reasons', '[]'::jsonb, 'questions', '[]'::jsonb, 'comment', ''), now()
         FROM assistant_routine_runs r JOIN assistant_routines j ON j.id = r.routine_id JOIN users u ON u.id = j.user_id,
              generate_series(1, 6) i
         WHERE u.email = '${EMAIL}' AND j.kind = 'summary';
         UPDATE assistant_routine_runs SET result = result || '{"comment": "The night was quiet. Answer the open question first."}'
         WHERE result->'questions' <> '[]'::jsonb;`);
    await page.goto('/assistant/routines');
    await card('summary')
        .getByRole('button', { name: 'Open the summary' })
        .first()
        .click();
    const summary = page.getByTestId('night-summary');
    await expect(summary).toContainText('Since yesterday');
    const row = page.getByTestId('summary-waiting');
    await expect(row.getByRole('img')).toHaveAccessibleName(
        new RegExp(`^Last 7 summaries: .*, ${waiting - 1}, ${waiting}$`),
    );
    await expect(row).toContainText('Since yesterday: 1 more');
    await shot('summary');
    await expect(summary).toContainText('The night was quiet.');
    // Its answer is written where the question is.
    await summary
        .getByRole('link', {
            name: `Add an answer: Do you take instalments ${RUN}?`,
        })
        .click();
    await expect(page).toHaveURL(/\/ai-knowledge\?tab=questions&answer=/);
    const answer = page.getByRole('dialog');
    await expect(answer.getByRole('textbox').first()).toHaveValue(
        `Do you take instalments ${RUN}?`,
    );
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/ai-knowledge\?tab=questions$/);
    // Ora gets the figures in a new chat.
    await page.goto('/assistant/routines');
    await card('summary')
        .getByRole('button', { name: 'Open the summary' })
        .first()
        .click();
    await summary.getByRole('button', { name: 'Ask Ora' }).click();
    await expect(page.getByTestId('night-summary')).toHaveCount(0);
    // In the member's own message: the test model repeats it in its answer.
    await expect(page.getByTestId('assistant-user-message')).toContainText(
        `Customers waiting for an answer: ${waiting} (${waiting - 1} in the summary before)`,
    );
    // The panel stays open from page to page until it is closed.
    await page.keyboard.press('Control+j');
    await expect(page.getByText('in the summary before')).toHaveCount(0);
});

test('a job prepares a change that waits for approval', async () => {
    const name = `Zeynep ${RUN}`;
    await page.goto('/assistant/routines');
    await page.getByTestId('routine-add-task').click();
    const dialog = page.getByRole('dialog');
    await dialog
        .getByLabel('What should Ora do?')
        .fill(
            `fake:tool:create_contact {"phone":"+90532${digits}0","name":"${name}"}`,
        );
    await dialog.getByLabel('Name').fill('New customer');
    await dialog.getByRole('button', { name: 'Add' }).click();
    const task = card('task');
    await task.getByRole('button', { name: 'Run now' }).click();
    await expect(
        task.getByText('A change waits for your approval'),
    ).toBeVisible({ timeout: 40_000 });
    const contacts = () =>
        sql(`SELECT count(*) FROM contacts WHERE name = '${name}'`);
    expect(contacts()).toBe('0');
    await shot('routines');
    await task.getByRole('link', { name: 'Open in the chat' }).first().click();
    const tool = page.locator('[data-tool="create_contact"]');
    await expect(tool).toHaveAttribute('data-state', 'pending');
    await shot('routine-approval');
    await tool.getByRole('button', { name: 'Approve and run' }).click();
    await expect.poll(contacts).toBe('1');
    // Paused it does nothing; deleted it is gone, its chat stays.
    await page.goto('/assistant/routines');
    await task.getByRole('button', { name: 'Pause' }).click();
    await expect(task).toHaveAttribute('data-status', 'paused');
    await task.getByRole('button', { name: 'Delete' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Delete' })
        .click();
    await expect(task).toHaveCount(0);
});

test('the chat proposes a routine with its time zone and credits', async () => {
    await page.goto('/assistant');
    const box = page.getByTestId('assistant-chat').getByRole('textbox');
    await box.fill(
        'fake:tool:create_routine {"kind":"task","instructions":"List my open tickets","days":["mon","tue","wed","thu","fri"],"time":"10:00"}',
    );
    await box.press('Enter');
    const tool = page.locator('[data-tool="create_routine"]');
    await expect(tool).toHaveAttribute('data-state', 'pending');
    await expect(tool).toContainText('10:00');
    await expect(tool).toContainText('Time zone');
    await expect(tool).toContainText('About how many credits');
    await expect(tool).not.toContainText('Other field');
    await shot('routine-card');
    await tool.getByRole('button', { name: 'Decline' }).click();
    await expect(tool).toHaveAttribute('data-state', 'denied');
});

test('the memory is off, then keeps preferences and refuses passwords', async () => {
    await page.goto('/assistant/settings');
    const memory = page.getByLabel('Remember my preferences');
    await expect(memory).not.toBeChecked();
    await memory.click();
    await expect(memory).toBeChecked();
    const add = page.getByRole('textbox', { name: 'Add a preference' });
    await add.fill('Keep answers short');
    await page.getByRole('button', { name: 'Add a preference' }).click();
    await expect(page.getByTestId('memories')).toContainText(
        'Keep answers short',
    );
    await add.fill('My password is example');
    await page.getByRole('button', { name: 'Add a preference' }).click();
    await expect(page.getByText('This is not kept')).toBeVisible();
    await add.fill('');
    await page
        .getByRole('button', { name: 'Correct: Keep answers short' })
        .click();
    await page
        .getByRole('textbox', { name: 'Correct' })
        .fill('Give me lists as tables');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('memories')).toContainText(
        'Keep answers short',
    );
    await expect(page.getByTestId('memories')).toContainText('You added it');
    await page
        .getByRole('button', { name: 'Correct: Keep answers short' })
        .click();
    const correct = page.getByRole('textbox', { name: 'Correct' });
    await correct.fill('Give me lists as tables');
    await correct.press('Enter');
    await expect(page.getByTestId('memories')).toContainText(
        'Give me lists as tables',
    );
    // A long one grows in its box, is cut in the list and never wider.
    const long = `${'In the table, put the name first, then the last message. '.repeat(3)}${'x'.repeat(100)}`;
    await add.fill('First line');
    await add.press('Shift+Enter');
    await add.pressSequentially('second line');
    await expect(add).toHaveValue('First line\nsecond line');
    await add.fill('x'.repeat(301));
    await expect(page.getByText('301 of 300 characters used')).toBeAttached();
    await expect(
        page.getByRole('button', { name: 'Add a preference' }),
    ).toBeDisabled();
    await add.fill(long);
    await expect(page.getByText(`${long.length} / 300`)).toBeVisible();
    await shot('ora-settings-long');
    await add.press('Enter');
    await expect(add).toHaveValue('');
    const whole = page.getByRole('button', { name: 'Show all of it' });
    await whole.click();
    await page.getByRole('button', { name: 'Show less' }).click();
    await expect(whole).toHaveAttribute('aria-expanded', 'false');
    await page.getByLabel('Greet me after a break').click();
    await expect(page.getByLabel('Greet me after a break')).toBeChecked();
    await shot('ora-settings');
    await page
        .getByRole('button', { name: 'Forget: Give me lists as tables' })
        .click();
    await page.getByRole('button', { name: 'Forget: In the table' }).click();
    await expect(page.getByText('No preferences yet')).toBeVisible();
    await shot('ora-settings-empty');
    await page.getByRole('button', { name: 'Keep answers short' }).click();
    await expect(page.getByTestId('memories')).toContainText(
        'Keep answers short',
    );
});

test('after a break Ora names what is open, once', async () => {
    const thread = sql(
        `INSERT INTO assistant_threads (user_id, title) SELECT id, 'Open' FROM users WHERE email = '${EMAIL}' RETURNING id`,
    );
    sql(
        `INSERT INTO assistant_messages (thread_id, role, status, parts) VALUES ('${thread}', 'assistant', 'pending_approval',
             '[{"type": "tool", "id": "c1", "name": "schedule_campaign", "state": "pending", "write": true, "args": {},
                "records": [{"id": "x", "name": "January offer"}], "people": {"count": 240}}]')`,
    );
    const away = (minutes: number) =>
        page.evaluate((ms) => {
            for (const k of Object.keys(localStorage))
                if (k.startsWith('ora:last-here:'))
                    localStorage.setItem(k, String(Date.now() - ms));
        }, minutes * 60_000);
    // The page is shown before it runs: it notes the visit once it does.
    const noted = () =>
        page.waitForFunction(() =>
            Object.keys(localStorage).some(
                (k) =>
                    k.startsWith('ora:last-here:') &&
                    Date.now() - Number(localStorage.getItem(k)) < 60_000,
            ),
        );
    const greeting = page.getByTestId('ora-greeting');
    await page.goto('/contacts');
    await noted();
    await away(10);
    await page.reload();
    await noted();
    await expect(greeting).toHaveCount(0);
    await away(31);
    await page.reload();
    await expect(greeting).toContainText('Welcome back, Derya');
    await expect(greeting).toContainText('1 thing is waiting for you');
    await expect(greeting).toContainText(
        'A campaign is waiting for your approval',
    );
    await expect(greeting).toContainText('January offer, 240 people');
    await shot('greeting');
    await greeting
        .getByRole('link', { name: 'Review: January offer, 240 people' })
        .click();
    await expect(page).toHaveURL(new RegExp(`chat=${thread}`));
    await expect(greeting).toHaveCount(0);
    // The same thing is not named again today.
    await noted();
    await away(31);
    const asked = page.waitForResponse('**/bff/assistant-greeting');
    await page.reload();
    expect(await (await asked).json()).toMatchObject({ data: { items: [] } });
    await expect(greeting).toHaveCount(0);
});

test('a suggestion is compared, applied and taken back', async () => {
    const prompt = () =>
        sql(`SELECT system_prompt FROM ai_profiles WHERE name = '${PROFILE}'`);
    await page.goto('/ai-profiles');
    await page.getByRole('link', { name: 'Ora’s suggestions' }).click();
    const s = page
        .getByTestId('profile-suggestion')
        .filter({ hasText: PROFILE });
    await expect(s.getByTestId('suggestion-new').locator('ins')).toContainText(
        ADDITION,
    );
    await expect(
        s.getByRole('link', { name: /Open the conversation/ }),
    ).toHaveCount(2);
    await shot('suggestion');
    expect(prompt()).toBe(PROMPT);
    // Somebody changes the profile while the page is open.
    sql(
        `UPDATE ai_profiles SET system_prompt = 'Changed' WHERE name = '${PROFILE}'`,
    );
    await s.getByRole('button', { name: 'Apply' }).click();
    await expect(
        page.getByText(
            /instructions of the Ora profile were changed meanwhile/,
        ),
    ).toBeVisible();
    await expect(s).toContainText('Changed');
    await s.getByRole('button', { name: 'Apply' }).click();
    await expect(s).toHaveAttribute('data-status', 'applied');
    expect(prompt()).toBe(`Changed\n\n${ADDITION}`);
    await s.getByRole('button', { name: 'Take back' }).click();
    await expect(s).toHaveAttribute('data-status', 'undone');
    expect(prompt()).toBe('Changed');
});

test('a narrow dark screen shows it all', async () => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.emulateMedia({ colorScheme: 'dark' });
    for (const [path, name] of [
        ['/assistant/routines', 'routines-phone'],
        ['/assistant/settings', 'settings-phone'],
        ['/ai-profiles/suggestions', 'suggestions-phone'],
    ] as const) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const wide = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(wide, path).toBeLessThanOrEqual(0);
        await shot(name);
    }
});
