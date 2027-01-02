import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * Inbox journey: an agent opens a conversation, replies and sees the
 * delivery state change live. Runs after identity.spec.ts, which creates the
 * agent.
 *
 * The E2E stack has no Meta mock and no app secret, so signed webhooks
 * cannot be delivered and nothing reaches WhatsApp. The test therefore
 * seeds the customer's message and later the delivery receipt directly in
 * the database, together with the realtime outbox event the webhook
 * processor would write in the same transaction; the worker relays it
 * through Centrifugo like any other event. Webhook processing itself is
 * covered by apps/backend/internal/app/inbox_integration_test.go.
 */

const AGENT = { email: 'ari@example.com', password: 'Another-strong-pass-73' };
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';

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

/**
 * Announces a change of a message in an unassigned conversation to the
 * inbox, as the API would: agents follow the unassigned pool (inbox:all
 * needs read_all), and the open conversation's own channel.
 */
function announce(conversationId: string) {
    sql(`INSERT INTO outbox_events (topic, payload)
         SELECT 'rt:' || ch, jsonb_build_object('type', type, 'v', 1,
                'id', gen_random_uuid(), 'ts', now(),
                'conversation_id', id, 'status', status, 'unread_count', unread_count)
         FROM conversations, unnest(ARRAY['conversation.updated', 'message.updated']) type,
              unnest(ARRAY['inbox:unassigned', 'conversation:' || id]) ch
         WHERE id = '${conversationId}';
         NOTIFY outbox;`);
}

test('an agent opens a conversation, replies and sees the delivery update', async ({
    page,
}) => {
    // A number whose account is disabled (the worker fails the send right
    // away instead of calling Meta) and a customer who just wrote in.
    const conversationId = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('E2E', '900000000001', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '900000000002', '+1 555 0100', 'E2E Shop' FROM a RETURNING id),
             c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('+905559990011', 'Deniz Müşteri') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                   SELECT n.id, c.id, 'inbound', 'wamid.e2e-1', 'text', 'Siparişim nerede?', 'received', 'webhook'
                   FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, 1 FROM m
        RETURNING id;`);
    expect(conversationId).toMatch(/^[0-9a-f-]{36}$/);

    await page.goto('/login');
    await page.getByLabel('E-mail').fill(AGENT.email);
    await page.getByLabel('Password', { exact: true }).fill(AGENT.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Ari') }),
    ).toBeVisible();

    // The sidebar leads to the inbox; the list is keyboard reachable.
    await page
        .locator('[data-sidebar="sidebar"]')
        .getByRole('link', { name: 'Inbox' })
        .click();
    await expect(page.getByRole('heading', { name: 'Inbox' })).toBeVisible();
    const item = page
        .getByTestId('conversation-item')
        .filter({ hasText: 'Deniz Müşteri' });
    await expect(item).toContainText('Siparişim nerede?');
    await expect(item.getByTestId('unread-count')).toHaveText('1');
    await item.focus();
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('thread-title')).toHaveText('Deniz Müşteri');
    await expect(page.getByTestId('message').first()).toContainText(
        'Siparişim nerede?',
    );
    await expect(page.getByText(/24h window until/)).toBeVisible();
    // Opening the conversation marks it read for the team.
    await expect
        .poll(() =>
            sql(
                `SELECT unread_count FROM conversations WHERE id = '${conversationId}'`,
            ),
        )
        .toBe('0');

    // Reply with the keyboard shortcut.
    const box = page.getByLabel('Reply', { exact: true });
    // Enter in the list took the keyboard into the conversation.
    await expect(box).toBeFocused();
    await box.fill('Kargoya verildi, yarın elinizde.');
    await box.press('Control+Enter');
    const reply = page.locator(
        '[data-testid="message"][data-direction="outbound"]',
    );
    await expect(reply).toContainText('Kargoya verildi');
    await expect(box).toHaveValue('');
    const messageId = sql(
        `SELECT id FROM messages WHERE direction = 'outbound' AND body LIKE 'Kargoya verildi%'`,
    );
    expect(messageId).toMatch(/^[0-9a-f-]{36}$/);

    // The worker settles the attempt (the seeded account cannot send).
    await expect
        .poll(
            () => sql(`SELECT status FROM messages WHERE id = '${messageId}'`),
            { timeout: 30_000 },
        )
        .not.toMatch(/^(pending|sending)$/);

    // Meta's delivery receipt arrives: the bubble updates without a reload.
    sql(`UPDATE messages SET status = 'delivered', status_rank = 4, delivered_at = now(), error_code = NULL,
             error_title = NULL, updated_at = now() WHERE id = '${messageId}';`);
    announce(conversationId);
    await expect(reply).toHaveAttribute('data-status', 'delivered', {
        timeout: 30_000,
    });
    await expect(reply.getByRole('img', { name: 'Delivered' })).toBeVisible();

    // Reactions sit on the message they react to, like in WhatsApp. The
    // customer reacts to our reply (the webhook's row, seeded): a badge on
    // the reply, no line of its own.
    sql(`UPDATE messages SET wamid = 'wamid.e2e-out' WHERE id = '${messageId}';
         INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, payload, status, source)
         SELECT phone_number_id, contact_id, 'inbound', 'wamid.e2e-r1', 'reaction', '👍',
                '{"type":"reaction","reaction":{"message_id":"wamid.e2e-out","emoji":"👍"}}', 'received', 'webhook'
         FROM messages WHERE id = '${messageId}';`);
    announce(conversationId);
    await expect(reply.getByTestId('reactions')).toHaveAccessibleName(
        'Reactions: Deniz Müşteri 👍',
        { timeout: 30_000 },
    );
    await expect(page.getByTestId('reaction-fallback')).toHaveCount(0);

    // The agent reacts to the customer's message from its hover menu; the
    // badge shows at once.
    const question = page.locator(
        '[data-testid="message"][data-direction="inbound"]',
    );
    await question.hover();
    await question.getByTestId('react').click();
    await page.getByRole('button', { name: '❤️' }).click();
    await expect(question.getByTestId('reactions')).toHaveAccessibleName(
        'Reactions: You ❤️',
    );
    await expect
        .poll(() =>
            sql(
                `SELECT payload->'reaction'->>'message_id' || ' ' || (payload->'reaction'->>'emoji')
                 FROM messages WHERE type = 'reaction' AND direction = 'outbound'`,
            ),
        )
        .toBe('wamid.e2e-1 ❤️');
    // The seeded account cannot send: once the worker settles it, pretend
    // Meta accepted it, so it stays on the message after the refresh.
    await expect
        .poll(
            () =>
                sql(
                    `SELECT status FROM messages WHERE type = 'reaction' AND direction = 'outbound'`,
                ),
            { timeout: 30_000 },
        )
        .not.toMatch(/^(pending|sending)$/);
    sql(`UPDATE messages SET status = 'sent', status_rank = 2, error_code = NULL, error_title = NULL,
             failure_class = NULL, wamid = 'wamid.e2e-r2'
         WHERE type = 'reaction' AND direction = 'outbound';`);
    announce(conversationId);
    await page.reload();
    await expect(question.getByTestId('reactions')).toHaveAccessibleName(
        'Reactions: You ❤️',
    );
    // Choosing the same emoji again removes it.
    await question.hover();
    await question.getByTestId('react').click();
    await page.getByRole('button', { name: '❤️' }).click();
    await expect(question.getByTestId('reactions')).toHaveCount(0);
    const removal = `type = 'reaction' AND direction = 'outbound' AND payload->'reaction'->>'emoji' = ''`;
    await expect
        .poll(() => sql(`SELECT status FROM messages WHERE ${removal}`), {
            timeout: 30_000,
        })
        .toMatch(/^(failed|unknown|sent)$/);
    // As above: the removal reached WhatsApp, so ❤️ stays removed.
    sql(`UPDATE messages SET status = 'sent', status_rank = 2, error_code = NULL, error_title = NULL,
             failure_class = NULL, wamid = 'wamid.e2e-r4' WHERE ${removal};`);
    announce(conversationId);
    await page.reload();
    await expect(question).toBeVisible();
    await expect(question.getByTestId('reactions')).toHaveCount(0);

    // A reaction to a message older than the history keeps a compact line.
    sql(`INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, payload, status, source)
         SELECT phone_number_id, contact_id, 'inbound', 'wamid.e2e-r3', 'reaction', '🔥',
                '{"type":"reaction","reaction":{"message_id":"wamid.e2e-ancient","emoji":"🔥"}}', 'received', 'webhook'
         FROM messages WHERE id = '${messageId}';`);
    announce(conversationId);
    await expect(page.getByTestId('reaction-fallback')).toHaveText(
        'Deniz Müşteri reacted 🔥 to an earlier message',
        { timeout: 30_000 },
    );

    // "+" after the quick reactions opens the full emoji picker; it finds
    // emojis by Turkish words too, and remembers what was used.
    const asked = page.locator('[data-wamid="wamid.e2e-1"]');
    await asked.hover();
    await asked.getByTestId('react').click();
    await page.getByTestId('reaction-more').click();
    const picker = page.getByTestId('emoji-picker');
    await expect(picker).toBeVisible();
    const search = picker.getByRole('searchbox', { name: 'Search emojis' });
    await expect(search).toBeFocused();
    await search.fill('roket');
    await picker.getByRole('gridcell', { name: 'Rocket' }).click();
    await expect(picker).toBeHidden();
    await expect(asked.getByTestId('reactions')).toHaveAccessibleName(
        'Reactions: You 🚀',
    );
    const lastReaction = `SELECT payload->'reaction'->>'emoji' FROM messages
         WHERE type = 'reaction' AND direction = 'outbound' ORDER BY created_at DESC LIMIT 1`;
    await expect.poll(() => sql(lastReaction)).toBe('🚀');
    // The keyboard works too: arrows from the search field, Enter picks.
    await expect
        .poll(
            () =>
                sql(
                    `SELECT status FROM messages WHERE type = 'reaction' AND direction = 'outbound'
                     AND payload->'reaction'->>'emoji' = '🚀'`,
                ),
            { timeout: 30_000 },
        )
        .not.toMatch(/^(pending|sending)$/);
    await asked.hover();
    await asked.getByTestId('react').click();
    await page.getByTestId('reaction-more').click();
    await picker.getByRole('searchbox').fill('kalp');
    // The list is filtered a moment after the typing; keys pressed before
    // that act on the old list.
    await expect(
        picker.getByRole('gridcell', { name: /^grinning face$/i }),
    ).toBeHidden();
    await expect(picker.getByRole('gridcell').first()).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(picker).toBeHidden();
    await expect.poll(() => sql(lastReaction)).not.toBe('🚀');

    // The composer's emoji button opens the same picker, with the recently
    // used emojis first, and types at the caret.
    const composer = page.getByLabel('Reply', { exact: true });
    await composer.fill('Merhaba');
    await page.getByTestId('composer-emoji').click();
    await expect(picker.getByTestId('emoji-recent')).toContainText('🚀');
    await picker
        .getByTestId('emoji-recent')
        .getByRole('button', { name: '🚀' })
        .click();
    await page.keyboard.press('Escape');
    await expect(picker).toBeHidden();
    await expect(composer).toHaveValue('Merhaba🚀');
    await expect(composer).toBeFocused();
    await composer.fill('');

    // Reply to a message: the hover menu quotes it above the composer and
    // the reply goes out as a WhatsApp reply (context) to it.
    await asked.hover();
    await asked.getByTestId('quote-reply').click();
    const bar = page.getByTestId('quote-bar');
    await expect(bar).toContainText('Deniz Müşteri');
    await expect(bar).toContainText('Siparişim nerede?');
    await expect(composer).toBeFocused();
    // Escape drops the quote; the context menu offers it again.
    await composer.press('Escape');
    await expect(bar).toBeHidden();
    await asked.getByText('Siparişim nerede?').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Reply', exact: true }).click();
    await expect(bar).toBeVisible();
    await composer.fill('Kargo takip numaranız 123.');
    await composer.press('Control+Enter');
    await expect(bar).toBeHidden();
    const quotedReply = page
        .locator('[data-testid="message"][data-direction="outbound"]')
        .filter({ hasText: 'Kargo takip numaranız' });
    await expect(quotedReply.getByTestId('quoted')).toContainText(
        'Siparişim nerede?',
    );
    expect(
        sql(
            `SELECT reply_to_wamid || ' ' || (payload->'context'->>'message_id') FROM messages
             WHERE body = 'Kargo takip numaranız 123.'`,
        ),
    ).toBe('wamid.e2e-1 wamid.e2e-1');

    // The customer quotes our earlier reply: the quote names us; clicking
    // it goes to the original and marks it for a moment.
    sql(`INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source, reply_to_wamid)
         SELECT phone_number_id, contact_id, 'inbound', 'wamid.e2e-q1', 'text', 'Teşekkürler!', 'received', 'webhook', 'wamid.e2e-out'
         FROM messages WHERE id = '${messageId}';`);
    announce(conversationId);
    const thanks = page.locator('[data-wamid="wamid.e2e-q1"]');
    await expect(thanks.getByTestId('quoted')).toContainText('You', {
        timeout: 30_000,
    });
    await expect(thanks.getByTestId('quoted')).toContainText('Kargoya verildi');
    await thanks.getByTestId('quoted').click();
    await expect(page.locator('[data-wamid="wamid.e2e-out"]')).toHaveAttribute(
        'data-highlighted',
        'true',
    );
    await expect(
        page.locator('[data-wamid="wamid.e2e-out"]'),
    ).not.toHaveAttribute('data-highlighted', 'true', { timeout: 5_000 });

    // A quote of a message that is not in the history says so.
    sql(`INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source, reply_to_wamid)
         SELECT phone_number_id, contact_id, 'inbound', 'wamid.e2e-q2', 'text', 'Bu hâlâ geçerli mi?', 'received', 'webhook', 'wamid.e2e-ancient'
         FROM messages WHERE id = '${messageId}';`);
    announce(conversationId);
    const old = page
        .locator('[data-wamid="wamid.e2e-q2"]')
        .getByTestId('quoted');
    await expect(old).toContainText('Earlier message', { timeout: 30_000 });
    await old.click();
    await expect(old).toHaveAttribute('data-state', 'missing');
    await expect(old).toContainText('This message is not available');

    // Outside the 24-hour window only templates can be sent.
    sql(
        `UPDATE conversations SET last_inbound_at = now() - interval '25 hours' WHERE id = '${conversationId}';`,
    );
    announce(conversationId);
    await expect(page.getByTestId('window-closed')).toBeVisible({
        timeout: 30_000,
    });
    await expect(page.getByText('24h window closed')).toBeVisible();
    // A quote is a free-form message: no reply action outside the window.
    await asked.hover();
    await expect(asked.getByTestId('quote-reply')).toHaveCount(0);

    // Outside the window a template goes out, filled for this customer:
    // an image header, one variable from the contact, one fixed text.
    sql(`INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
         SELECT account_id, 'e2e-inbox-offer', 'e2e_inbox_offer', 'tr', 'UTILITY', 'APPROVED',
                '[{"type":"HEADER","format":"IMAGE"},{"type":"BODY","text":"Merhaba {{1}}, {{2}} hazır."}]'::jsonb
         FROM phone_numbers WHERE phone_number_id = '900000000002';`);
    await page.reload();
    await page.getByRole('tab', { name: 'Template' }).click();
    await page.getByRole('combobox', { name: 'Template' }).click();
    await page.getByRole('option', { name: /e2e_inbox_offer/ }).click();
    await page.getByRole('radio', { name: 'Link' }).click();
    await page.getByLabel('Link').fill('https://cdn.example.com/siparis.jpg');
    // One person: typing comes first, a contact field is the other way.
    await page.getByRole('radio', { name: 'Contact field' }).first().click();
    await page.getByRole('combobox', { name: 'Body {{1}}' }).click();
    await page.getByRole('option', { name: 'Full name' }).click();
    await page.getByRole('textbox', { name: 'Body {{2}}' }).fill('siparişiniz');
    await expect(page.getByTestId('template-preview')).toContainText(
        'Merhaba Deniz Müşteri, siparişiniz hazır.',
    );
    // What Meta would charge is said before sending. Meta has not told the
    // seeded account's currency, so the fee is unknown, not 0.
    const fee = page.getByTestId('template-fee');
    await expect(fee).toHaveAttribute('data-status', 'unknown');
    await expect(fee).toContainText('unknown');
    await page.getByRole('button', { name: 'Send template' }).click();
    await expect
        .poll(() =>
            sql(
                `SELECT payload::text FROM messages WHERE type = 'template' AND contact_id =
                 (SELECT contact_id FROM conversations WHERE id = '${conversationId}')`,
            ),
        )
        .toContain('https://cdn.example.com/siparis.jpg');
    // It is said, and the keyboard is back on the template choice.
    await expect(page.getByText('Template sent')).toBeVisible();
    await expect(
        page.getByRole('combobox', { name: 'Template' }),
    ).toBeFocused();
    const payload = sql(
        `SELECT payload::text FROM messages WHERE type = 'template' AND contact_id =
         (SELECT contact_id FROM conversations WHERE id = '${conversationId}')`,
    );
    expect(payload).toContain('Deniz Müşteri');
    expect(payload).toContain('siparişiniz');
});

test('what a dropped connection did not confirm stays, and goes out once', async ({
    page,
}) => {
    const conversationId = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('E2E drop', '900000000011', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '900000000012', '+1 555 0111', 'E2E Drop' FROM a RETURNING id),
             c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('+905559990021', 'Kopan Bağlantı') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                   SELECT n.id, c.id, 'inbound', 'wamid.e2e-drop', 'text', 'Orada mısınız?', 'received', 'webhook'
                   FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, 1 FROM m
        RETURNING id;`);
    const count = (table: string, body: string) =>
        sql(`SELECT count(*) FROM ${table} WHERE body = '${body}'`);
    /**
     * Drops the connection of the next action that carries text: before the
     * server got it, or after, so that only its answer is lost.
     */
    const drop = async (text: string, received: boolean) => {
        let dropped = false;
        await page.route('**/*', async (route) => {
            const r = route.request();
            if (
                dropped ||
                !r.headers()['next-action'] ||
                !r.postData()?.includes(text)
            )
                return route.fallback();
            dropped = true;
            if (received) await route.fetch();
            await route.abort('connectionreset');
        });
    };

    await page.goto('/login');
    await page.getByLabel('E-mail').fill(AGENT.email);
    await page.getByLabel('Password', { exact: true }).fill(AGENT.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Ari') }),
    ).toBeVisible();
    const address = `/inbox?c=${conversationId}`;
    await page.goto(address);
    const box = page.getByLabel('Reply', { exact: true });
    const unsent = page.getByTestId('unsent');

    // The server never got it.
    const first = 'Buradayım, bakıyorum.';
    await drop('Buradayım', false);
    await box.fill(first);
    await box.press('Control+Enter');
    await expect(unsent).toContainText('Message not sent');
    await expect(unsent).toContainText(first);
    await expect(box).toHaveValue(first);
    expect(count('messages', first)).toBe('0');
    // Sending from the box is the same as "Try again".
    await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled();
    await box.press('Control+Enter');
    await expect(box).toHaveValue('');
    await expect(unsent).toHaveCount(0);
    expect(count('messages', first)).toBe('1');

    // The server got it and only the answer was lost: after a reload it is
    // still there to try again, and the customer gets it once.
    const second = 'Siparişiniz yolda.';
    await drop('yolda', true);
    await box.fill(second);
    await box.press('Control+Enter');
    await expect(unsent).toContainText(second);
    expect(count('messages', second)).toBe('1');
    await page.reload();
    await expect(box).toHaveValue(second);
    await unsent.getByRole('button', { name: 'Try again' }).click();
    await expect(unsent).toHaveCount(0);
    await expect(box).toHaveValue('');
    expect(count('messages', second)).toBe('1');
    // Confirmed: the same words again are a new message.
    await box.fill(second);
    await box.press('Control+Enter');
    await expect(box).toHaveValue('');
    expect(count('messages', second)).toBe('2');

    // An internal note, too.
    const note = 'Müşteri akşam aranacak.';
    await page.getByTestId('composer-note').click();
    const noteBox = page.locator('#conversation-note');
    await drop('aranacak', true);
    await noteBox.fill(note);
    await noteBox.press('Control+Enter');
    await expect(unsent).toContainText('Note not saved');
    await expect(noteBox).toHaveValue(note);
    await unsent.getByRole('button', { name: 'Try again' }).click();
    await expect(unsent).toHaveCount(0);
    await expect(noteBox).toHaveValue('');
    expect(count('conversation_notes', note)).toBe('1');

    // A message that was sent to try a campaign out says so.
    await expect(page.getByTestId('campaign-test')).toHaveCount(0);
    sql(`INSERT INTO campaign_tests (message_id, sent_by)
         SELECT id, gen_random_uuid() FROM messages WHERE body = '${first}'`);
    await page.goto(address);
    const tried = page.getByTestId('message').filter({ hasText: first });
    await expect(tried.getByTestId('campaign-test')).toHaveText(
        'Campaign test',
    );
    await expect(page.getByTestId('campaign-test')).toHaveCount(1);
});

test('a deleted message is a line with an explanation, a poll a message', async ({
    page,
}) => {
    const conversationId = sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('E2E kinds', '900000000021', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '900000000022', '+1 555 0122', 'E2E Kinds' FROM a RETURNING id),
             c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('+905559990031', 'Silinen Mesaj') RETURNING id),
             p AS (INSERT INTO messages (id, phone_number_id, contact_id, direction, wamid, type, body, payload, status, source)
                   SELECT uuidv7(interval '-2 minutes'), n.id, c.id, 'inbound', 'wamid.e2e-poll', 'unsupported', '',
                          '{"unsupported": {"type": "poll_creation"}}', 'received', 'webhook'
                   FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at),
             r AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, payload, status, source)
                   SELECT n.id, c.id, 'inbound', 'wamid.e2e-revoke', 'unsupported', '',
                          '{"unsupported": {"type": "revoke"}}', 'received', 'webhook' FROM n, c)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, unread_count)
        SELECT contact_id, phone_number_id, id, occurred_at, 1 FROM p
        RETURNING id;`);

    await page.goto('/login');
    await page.getByLabel('E-mail').fill(AGENT.email);
    await page.getByLabel('Password', { exact: true }).fill(AGENT.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Ari') }),
    ).toBeVisible();
    await page.goto(`/inbox?c=${conversationId}`);

    const poll =
        'The customer sent a poll. WhatsApp does not pass on its content.';
    await expect(
        page
            .getByTestId('conversation-item')
            .filter({ hasText: 'Silinen Mesaj' }),
    ).toContainText(poll);
    await expect(page.getByTestId('message')).toHaveCount(1);
    await expect(page.getByTestId('message')).toContainText(poll);
    const line = page.getByTestId('message-notice');
    await expect(line).toHaveText(/^The customer deleted a message · \d/);

    const hint = page.getByRole('tooltip', {
        name: 'WhatsApp does not say which message was deleted.',
    });
    const button = line.getByRole('button');
    // One movement before the page is interactive is lost; a real mouse goes
    // on moving.
    await expect(async () => {
        await page.mouse.move(0, 0);
        await button.hover();
        await expect(hint).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await page.mouse.move(0, 0, { steps: 5 });
    await expect(hint).toBeHidden();
    await button.click();
    await expect(hint).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(hint).toBeHidden();
    await page.mouse.move(0, 0, { steps: 5 });
    await button.blur();
    await button.focus();
    await expect(hint).toBeVisible();
});

test('live updates, fast switching and marking read in bulk without reloads', async ({
    page,
}) => {
    // Six customers who wrote; the last one is the newest.
    sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('E2E live', '900000000031', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '900000000032', '+1 555 0132', 'E2E Live' FROM a RETURNING id),
             c AS (INSERT INTO contacts (phone_e164, profile_name)
                   SELECT '+90555999004' || i, 'Live Customer ' || i FROM generate_series(1, 6) i RETURNING id, profile_name),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source, occurred_at)
                   SELECT n.id, c.id, 'inbound', 'wamid.e2e-live-' || right(c.profile_name, 1), 'text',
                          'Hello from ' || right(c.profile_name, 1), 'received', 'webhook',
                          now() - interval '1 minute' + right(c.profile_name, 1)::int * interval '1 second'
                   FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, 1 FROM m;`);
    const conversation = (i: number) =>
        `(SELECT v.id FROM conversations v JOIN contacts c ON c.id = v.contact_id WHERE c.phone_e164 = '+90555999004${i}')`;
    const unread = () =>
        sql(`SELECT count(*) FROM conversations v JOIN contacts c ON c.id = v.contact_id
             WHERE c.phone_e164 LIKE '+90555999004%' AND v.unread_count > 0`);

    // The menu and the tab's title count every conversation Ari may see.
    const menuFollows = async () => {
        const n =
            sql(`SELECT count(*) FROM conversations v JOIN phone_numbers p ON p.id = v.phone_number_id
                       WHERE v.status = 'open' AND v.unread_count > 0 AND NOT p.notification_only
                         AND (v.assignee_id IS NULL OR v.assignee_id = (SELECT id FROM users WHERE email = '${AGENT.email}'))`);
        const badge = page.getByTestId('nav-unread');
        if (n === '0') {
            await expect(badge).toHaveCount(0);
            await expect(page).toHaveTitle(/^(?!\(\d)/);
        } else {
            await expect(badge).toContainText(n);
            await expect(page).toHaveTitle(new RegExp(`^\\(${n}\\) `));
        }
    };

    await page.goto('/login');
    await page.getByLabel('E-mail').fill(AGENT.email);
    await page.getByLabel('Password', { exact: true }).fill(AGENT.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Ari') }),
    ).toBeVisible();
    await page.goto('/inbox?q=Live+Customer');
    const items = page.getByTestId('conversation-item');
    const item = (i: number) => items.filter({ hasText: `Live Customer ${i}` });
    await expect(items).toHaveCount(6);
    await expect(page.getByTestId('topbar')).toHaveAttribute(
        'data-realtime',
        'connected',
    );
    // From here on the page itself is never read again.
    const pages: string[] = [];
    page.on('request', (r) => {
        if (r.method() === 'GET' && new URL(r.url()).pathname === '/inbox')
            pages.push(r.url());
    });

    // Clicking on without waiting: the last one is shown, not the slowest.
    let held = 0;
    await page.route(/\/bff\/inbox\/conversations\/[^?]+\?/, async (route) => {
        if (held++ < 2) {
            await new Promise((r) => setTimeout(r, 1500));
        }
        await route.continue().catch(() => {});
    });
    await item(6).click();
    await item(5).click();
    await item(4).click();
    const title = page.getByTestId('thread-title');
    await expect(title).toHaveText('Live Customer 4');
    await page.waitForTimeout(2000);
    await expect(title).toHaveText('Live Customer 4');
    await expect(page.getByTestId('message')).toContainText('Hello from 4');
    // Only the conversation that was shown is read.
    await expect(item(4).getByTestId('unread-count')).toHaveCount(0);
    await expect.poll(unread).toBe('5');

    // A message for another conversation moves its row to the top.
    sql(`WITH m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source)
                    SELECT phone_number_id, contact_id, 'inbound', 'wamid.e2e-live-more', 'text', 'Are you there?', 'received', 'webhook'
                    FROM conversations WHERE id = ${conversation(1)} RETURNING id, occurred_at)
         UPDATE conversations SET last_message_id = m.id, last_message_at = m.occurred_at, last_inbound_at = m.occurred_at, unread_count = 2
         FROM m WHERE conversations.id = ${conversation(1)};
         INSERT INTO outbox_events (topic, payload)
         SELECT 'rt:inbox:unassigned', jsonb_build_object('type', 'message.created', 'v', 1, 'id', gen_random_uuid(), 'ts', now(),
                'conversation_id', ${conversation(1)}, 'direction', 'inbound');
         NOTIFY outbox;`);
    await expect(items.first()).toContainText('Are you there?');
    await expect(items.first().getByTestId('unread-count')).toHaveText('2');
    await expect(title).toHaveText('Live Customer 4');

    // Back leads to the list as it was.
    await page.goBack();
    await expect(title).toHaveText('Live Customer 5');
    await expect(item(5).getByTestId('unread-count')).toHaveCount(0);

    // Two chosen ones, then every one the search matches.
    await page.getByTestId('bulk-button').click();
    await item(1).click();
    await item(2).click();
    await expect(page.getByTestId('bulk-count')).toHaveText('2 chosen');
    await expect(title).toHaveText('Live Customer 5');
    await page.getByTestId('bulk-read').click();
    await expect(
        page.getByText('2 conversations marked as read.'),
    ).toBeVisible();
    await expect(item(1).getByTestId('unread-count')).toHaveCount(0);
    expect(unread()).toBe('2');
    await menuFollows();

    await page.getByTestId('bulk-button').click();
    await page.getByTestId('bulk-more').click();
    await page.getByTestId('bulk-read-all').click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Mark 2 conversations as read?');
    await expect(dialog).toContainText('not sent read receipts');
    await dialog.getByRole('button', { name: 'Mark 2 as read' }).click();
    await expect(page.getByTestId('unread-count')).toHaveCount(0);
    expect(unread()).toBe('0');
    await menuFollows();

    // Too many requests: the list stays, the panel waits and goes on itself.
    let refusals = 0;
    await page.route(
        /\/bff\/inbox\/conversations\/[^?]+\?parts=conversation/,
        async (route) => {
            if (refusals++ > 0) return route.fallback();
            await route.fulfill({
                status: 429,
                headers: { 'Retry-After': '2' },
                json: { ok: false, code: 'RATE_LIMITED', message: '' },
            });
        },
    );
    await item(3).click();
    await expect(page.getByTestId('busy-notice')).toBeVisible();
    await expect(items).toHaveCount(6);
    await expect(title).toHaveText('Live Customer 3');
    expect(refusals).toBeGreaterThan(1);
    expect(pages).toEqual([]);
});
