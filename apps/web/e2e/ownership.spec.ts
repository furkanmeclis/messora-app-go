import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { TYPING_MS } from '../src/lib/single-keys';
import { totp } from './totp';

/**
 * Who takes care of a conversation: whoever replies takes it, "no reply
 * needed", what is overdue, handing over everything of a team mate, the
 * alerts about waiting customers, and contacts in the trash.
 *
 * Runs after identity.spec.ts. Like management.spec.ts it joins as a fresh
 * admin; the manager and the customers' messages are written straight into
 * the database (see inbox.spec.ts). Everything carries RUN, so the spec
 * also passes on a kept stack.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const RUN = Date.now().toString(36);
const PASSWORD = 'Plenty-of-entropy-58';
const ADMIN = { name: `Ada ${RUN}`, email: `ada+${RUN}@example.com` };
const MANAGER = { name: `Milo ${RUN}`, email: `milo+${RUN}@example.com` };
const DIGITS = String(Date.now() % 1_000_000).padStart(6, '0');
// Meta's ids are digits.
const NUMBER = `9${Date.now()}`;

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

function invite(email: string, role: string): string {
    const token = `msi_${randomBytes(32).toString('base64url')}`;
    sql(`INSERT INTO user_invitations (email, role_id, token_hash, expires_at)
         SELECT '${email}', id, sha256(convert_to('${token}', 'UTF8')), now() + interval '1 hour'
         FROM roles WHERE key = '${role}';`);
    return token;
}

/** A customer who wrote so many minutes ago; returns the conversation. */
function customer(
    i: number,
    name: string,
    minutes: number,
    owner = '',
): string {
    return sql(`
        WITH c AS (INSERT INTO contacts (phone_e164, profile_name)
                   VALUES ('+90555${DIGITS}${i}', '${name} ${RUN}') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source, occurred_at)
                   SELECT n.id, c.id, 'inbound', 'wamid.own-${RUN}-${i}', 'text', 'Teşekkürler ${i}', 'received', 'webhook',
                          now() - interval '${minutes} minutes'
                   FROM phone_numbers n, c WHERE n.phone_number_id = '${NUMBER}' RETURNING id, phone_number_id, contact_id, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, waiting_since, assignee_id)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, occurred_at,
               (SELECT id FROM users WHERE email = '${owner}') FROM m
        RETURNING id;`);
}

const row = (p: Page, name: string) =>
    p.getByTestId('conversation-item').filter({ hasText: `${name} ${RUN}` });

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

test.beforeAll(async ({ browser }) => {
    sql(`WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                    VALUES ('Ownership', '${NUMBER}', '\\x00', 'disabled') RETURNING id)
         INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
         SELECT id, '${NUMBER}', '+1 555 0177', 'Ownership' FROM a;`);
    context = await browser.newContext();
    page = await context.newPage();
    await page.goto(`/invite?token=${invite(ADMIN.email, 'admin')}`);
    await page.getByLabel('Your name').fill(ADMIN.name);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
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
    sql(`UPDATE conversations SET status = 'closed' WHERE phone_number_id =
         (SELECT id FROM phone_numbers WHERE phone_number_id = '${NUMBER}');`);
    await context?.close();
});

test('whoever replies takes the conversation', async () => {
    const id = customer(1, 'Reply', 3);
    await page.goto(`/inbox?c=${id}`);
    await expect(page.getByTestId('thread-title')).toHaveText(`Reply ${RUN}`);
    await page.getByLabel('Reply', { exact: true }).fill('Rica ederiz.');
    await page.getByLabel('Reply', { exact: true }).press('Control+Enter');
    await expect
        .poll(() =>
            sql(
                `SELECT u.email FROM conversations c JOIN users u ON u.id = c.assignee_id WHERE c.id = '${id}'`,
            ),
        )
        .toBe(ADMIN.email);
    await page.goto('/inbox?assignee=me');
    await expect(row(page, 'Reply')).toBeVisible();
});

test('"no reply needed" takes a conversation out of the waiting list', async () => {
    const listed = customer(2, 'Thanks', 4, ADMIN.email);
    const opened = customer(3, 'Bye', 5, ADMIN.email);
    const waits = (id: string) =>
        sql(
            `SELECT waiting_since IS NOT NULL FROM conversations WHERE id = '${id}'`,
        );

    // In the list.
    await page.goto('/inbox?waiting=1&assignee=me');
    await expect(row(page, 'Thanks')).toBeVisible();
    await page
        .getByRole('button', { name: `Thanks ${RUN}: no reply needed` })
        .click();
    await expect(row(page, 'Thanks')).toHaveCount(0);
    expect(waits(listed)).toBe('f');

    // In the conversation, with the keyboard, and back.
    await page.goto(`/inbox?assignee=me&c=${opened}`);
    const button = page.getByTestId('no-reply');
    await expect(button).toContainText('No reply needed');
    await page.getByTestId('thread-title').click();
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await page.keyboard.press('y');
    await expect(button).toContainText('Reply needed after all');
    expect(waits(opened)).toBe('f');
    await button.click();
    await expect(button).toContainText('No reply needed');
    expect(waits(opened)).toBe('t');
});

test('the tabs show how many they hold, and letters act on the open one', async () => {
    const id = customer(9, 'Letters', 4);
    const closed = customer(0, 'Above', 2);
    const state = () =>
        sql(`SELECT c.status || '/' || coalesce(u.email, '') FROM conversations c
             LEFT JOIN users u ON u.id = c.assignee_id WHERE c.id = '${id}'`);
    await page.goto(`/inbox?q=${RUN}&c=${id}`);
    const tab = (name: RegExp) => page.getByRole('radio', { name });
    const number = async (name: RegExp) =>
        Number(await tab(name).locator('[data-slot=count]').innerText());
    await expect(page.locator('[data-slot=count]')).toHaveCount(3);
    const mine = await number(/^Mine/);
    const free = await number(/^Unassigned/);
    await expect(tab(/^All/)).toHaveAccessibleName(/^All \d+$/);

    const press = async (key: string) => {
        await page.evaluate(() =>
            (document.activeElement as HTMLElement)?.blur(),
        );
        // Letters right after one another are text, not shortcuts.
        await page.waitForTimeout(TYPING_MS + 50);
        await page.keyboard.press(key);
    };
    // Letters typed into a field are text.
    const reply = page.getByLabel('Reply', { exact: true });
    await reply.pressSequentially('dk', { delay: 400 });
    await expect(reply).toHaveValue('dk');
    expect(state()).toBe('open/');
    await reply.fill('');

    await press('d');
    await expect.poll(state).toBe(`open/${ADMIN.email}`);
    await expect.poll(() => number(/^Mine/)).toBe(mine + 1);
    await expect.poll(() => number(/^Unassigned/)).toBe(free - 1);
    await press('t');
    await expect(page.getByTestId('tab-tickets')).toHaveAttribute(
        'aria-selected',
        'true',
    );
    // J and P walk through the list; K closes instead of walking.
    await press('p');
    await expect(page.getByTestId('thread-title')).toHaveText(`Above ${RUN}`);
    await press('j');
    await expect(page.getByTestId('thread-title')).toHaveText(`Letters ${RUN}`);
    await press('k');
    await expect.poll(state).toBe(`closed/${ADMIN.email}`);
    await expect.poll(() => number(/^Mine/)).toBe(mine);
    // Closed conversations are not what the numbers are of.
    await page.goto('/inbox?status=closed');
    await expect(row(page, 'Letters')).toBeVisible();
    await expect(page.locator('[data-slot=count]')).toHaveCount(0);
    sql(`UPDATE conversations SET status = 'closed' WHERE id = '${closed}'`);
});

test('what waits too long is marked and filtered', async () => {
    customer(4, 'Late', 90, ADMIN.email);
    await page.goto('/inbox?assignee=me');
    await expect(
        row(page, 'Late').getByTestId('list-waiting-since'),
    ).toContainText('Overdue');
    await page.getByTestId('filter-overdue').click();
    await expect(page).toHaveURL(/overdue=1/);
    await expect(row(page, 'Late')).toBeVisible();
    await expect(row(page, 'Bye')).toHaveCount(0);

    await page.goto('/tickets');
    await page.getByTestId('tickets-overdue').click();
    await expect(page).toHaveURL(/overdue=1/);
});

test('a manager writes first, and everything of theirs is handed over', async ({
    browser,
}) => {
    const other = await browser.newContext();
    const p = await other.newPage();
    await p.goto(`/invite?token=${invite(MANAGER.email, 'manager')}`);
    await p.getByLabel('Your name').fill(MANAGER.name);
    await p.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await p.getByRole('button', { name: 'Join' }).click();
    await expect(p.getByRole('heading', { level: 1 })).toContainText('Milo');
    const id = sql(`INSERT INTO contacts (phone_e164, name)
         VALUES ('+90555${DIGITS}5', 'New ${RUN}') RETURNING id;`);
    await p.goto(`/contacts/${id}`);
    await expect(p.getByTestId('write-to-contact')).toBeVisible();
    await other.close();

    const first = customer(6, 'One', 6, MANAGER.email);
    customer(7, 'Two', 7, MANAGER.email);
    await page.goto('/inbox');
    await page.getByTestId('team-workload').click();
    const person = page
        .getByTestId('team-person')
        .filter({ hasText: MANAGER.name });
    await expect(person).toContainText('2 open conversations');
    await person.getByTestId('hand-over').click();
    const dialog = page.getByTestId('hand-over-dialog');
    await expect(dialog).toContainText('2 open conversations');
    await dialog.getByRole('combobox', { name: 'Person' }).click();
    await page.getByRole('option', { name: /^Me\b/ }).click();
    await dialog.getByTestId('hand-over-confirm').click();
    await expect(dialog).toBeHidden();
    await expect(person).toContainText('0 open conversations');
    expect(
        sql(
            `SELECT u.email FROM conversations c JOIN users u ON u.id = c.assignee_id WHERE c.id = '${first}'`,
        ),
    ).toBe(ADMIN.email);
    expect(
        sql(`SELECT count(*) FROM audit_logs a JOIN users u ON u.id = a.actor_id
             WHERE a.action = 'conversation.bulk_handover' AND u.email = '${ADMIN.email}'`),
    ).toBe('1');
});

test('the waiting time of the alerts is set by the company', async () => {
    await page.goto('/settings/notifications');
    const section = page.locator('section').filter({
        has: page.getByRole('heading', { name: 'Waiting customers' }),
    });
    const minutes = section.getByRole('spinbutton').first();
    await expect(minutes).toHaveValue('30');
    const save = async (value: string) => {
        await minutes.fill(value);
        await section.getByRole('button', { name: 'Save' }).click();
        // The whole text: "Unsaved changes" is on the page before the save,
        // and a reload too early cancels it.
        await expect(page.getByText('Saved', { exact: true })).toBeVisible();
        await page.reload();
        await expect(minutes).toHaveValue(value);
    };
    await save('45');
    await save('30');
});

test('"no reply needed" for many at once, and taking it back', async () => {
    const auto = customer(10, 'Bulk one', 20);
    const real = customer(11, 'Bulk two', 21);
    const team = customer(12, 'Bulk three', 22);
    sql(`INSERT INTO auto_reply_checks (message_id, contact_id, phone_number_id, verdict, decided_by, text_hash)
         SELECT m.id, m.contact_id, m.phone_number_id, 'automatic', 'signals', 'x'
         FROM messages m JOIN conversations c ON c.last_message_id = m.id WHERE c.id = '${auto}';
         WITH h AS (INSERT INTO conversation_handoffs (conversation_id, from_type, to_type, actor_type, reason)
                    VALUES ('${team}', 'ai', 'pool', 'ai', 'customer_request') RETURNING id)
         UPDATE conversations SET owner_type = 'human', pending_handoff_id = (SELECT id FROM h) WHERE id = '${team}';
         -- The team was told already: no news covers the buttons meanwhile.
         UPDATE conversations SET pool_alerted_for = waiting_since WHERE id IN ('${auto}', '${real}', '${team}');`);
    const waiting = () =>
        sql(`SELECT string_agg(split_part(p.profile_name, ' ', 2), ',' ORDER BY p.profile_name)
             FROM conversations c JOIN contacts p ON p.id = c.contact_id
             WHERE c.id IN ('${auto}', '${real}', '${team}') AND c.waiting_since IS NOT NULL`);
    const since = sql(
        `SELECT waiting_since FROM conversations WHERE id = '${real}'`,
    );

    // The waiting list, then only the automatic replies of it.
    await page.goto(`/inbox?waiting=1&q=Bulk`);
    await expect(row(page, 'Bulk two')).toBeVisible();
    await page.getByTestId('filter-auto-replies').click();
    await expect(page).toHaveURL(/auto=1/);
    await expect(row(page, 'Bulk one')).toBeVisible();
    await expect(row(page, 'Bulk two')).toHaveCount(0);
    await page.getByTestId('filter-auto-replies').click();
    await expect(row(page, 'Bulk two')).toBeVisible();

    // Every waiting one that matches: the number first; the one the team
    // was asked for stays unless it is ticked.
    await page.getByTestId('bulk-button').click();
    await page.getByTestId('bulk-more').click();
    await page.getByTestId('bulk-no-reply-all').click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('2 conversations leave');
    await expect(dialog.getByTestId('bulk-handed-over')).toContainText(
        '1 more waits for an answer from the team',
    );
    await dialog.getByRole('button', { name: 'No reply needed' }).click();
    await expect(row(page, 'Bulk one')).toHaveCount(0);
    await expect(row(page, 'Bulk three')).toBeVisible();
    expect(waiting()).toBe('three');

    // Undo stands in the notification.
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, 'Bulk one')).toBeVisible();
    await expect(row(page, 'Bulk two')).toBeVisible();
    expect(waiting()).toBe('one,three,two');
    expect(
        sql(`SELECT waiting_since FROM conversations WHERE id = '${real}'`),
    ).toBe(since);

    // Chosen ones without a handover need no question. A notification stays
    // as long as the pointer is on it, and covers the button.
    await page.mouse.move(900, 600);
    await page.getByTestId('bulk-button').click();
    await row(page, 'Bulk one').click();
    await page.getByTestId('bulk-no-reply').click();
    await expect(row(page, 'Bulk one')).toHaveCount(0);
    expect(waiting()).toBe('three,two');
});

test('a deleted contact waits in the trash and comes back', async () => {
    const conversation = customer(8, 'Trash', 2, ADMIN.email);
    const id = sql(
        `SELECT contact_id FROM conversations WHERE id = '${conversation}'`,
    );
    const remove = async () => {
        await page.goto(`/contacts/${id}`);
        await page.getByRole('button', { name: 'Delete', exact: true }).click();
    };
    await remove();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('30 days');
    await dialog.getByRole('button', { name: /delete/i }).click();
    await expect(page).toHaveURL(/\/contacts$/);
    await page.goto(`/contacts?q=Trash+${RUN}`);
    await expect(page.getByText(`Trash ${RUN}`)).toHaveCount(0);
    await page.goto('/inbox?assignee=me');
    await expect(row(page, 'Late')).toBeVisible();
    await expect(row(page, 'Trash')).toHaveCount(0);

    await page.goto('/contacts');
    await page.getByRole('link', { name: 'Trash' }).click();
    const line = page
        .getByTestId('trash-row')
        .filter({ hasText: `Trash ${RUN}` });
    await line.getByTestId('restore').click();
    await expect(line).toHaveCount(0);
    await page.goto('/inbox?assignee=me');
    await expect(row(page, 'Trash')).toBeVisible();

    // Asked to erase: gone at once, never in the trash.
    await remove();
    await dialog.getByTestId('erase-now').click();
    await dialog.getByRole('button', { name: /good/i }).click();
    await expect(page).toHaveURL(/\/contacts$/);
    expect(sql(`SELECT count(*) FROM contacts WHERE id = '${id}'`)).toBe('0');
});
