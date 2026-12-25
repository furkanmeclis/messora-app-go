import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * Sent templates in the conversation view look like what the customer
 * received on WhatsApp: header, body with its values and
 * formatting, footer, buttons (links open in a new tab, copy code and the
 * one-time code copy), carousel, offer countdown, and a neat card when the
 * template no longer exists. Needs identity.spec.ts (the agent).
 *
 * Like inbox.spec.ts the number's account is seeded disabled: the worker
 * settles each send at once without calling Meta, and what the inbox shows
 * is the snapshot stored when the message was queued, so delivery does not
 * matter here. The second test seeds snapshots of every other template
 * type straight into the database; with E2E_SHOTS=<dir> it also saves
 * light and dark screenshots of both conversations.
 */

const AGENT = { email: 'ari@example.com', password: 'Another-strong-pass-73' };
const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
// Fresh numbers per run, so the spec can run again on a kept stack.
const RUN = String(Date.now() % 1_000_000).padStart(6, '0');
const WABA = `9001${RUN}`;
const PHONE_ID = `9002${RUN}`;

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

/** A conversation of a new customer on the render test's number. */
function seedConversation(phone: string, name: string, text: string): string {
    return sql(`
        WITH n AS (SELECT id FROM phone_numbers WHERE phone_number_id = '${PHONE_ID}'),
             c AS (INSERT INTO contacts (phone_e164, profile_name) VALUES ('${phone}', '${name}') RETURNING id),
             m AS (INSERT INTO messages (phone_number_id, contact_id, direction, wamid, type, body, status, source, occurred_at, created_at)
                   SELECT n.id, c.id, 'inbound', 'wamid.e2e-tpl-${phone.slice(1)}', 'text', '${text}', 'received', 'webhook',
                          now() - interval '2 hours', now() - interval '2 hours'
                   FROM n, c RETURNING id, phone_number_id, contact_id, occurred_at)
        INSERT INTO conversations (contact_id, phone_number_id, last_message_id, last_message_at, last_inbound_at, unread_count)
        SELECT contact_id, phone_number_id, id, occurred_at, occurred_at, 0 FROM m
        RETURNING id;`);
}

async function signIn(page: Page, locale: 'en' | 'tr' = 'en') {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(AGENT.email);
    await page.getByLabel('Password', { exact: true }).fill(AGENT.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Ari', locale) }),
    ).toBeVisible();
}

/** Fills a template variable with fixed text in the composer. */
async function fixed(page: Page, slot: string, value: string) {
    const row = page.getByTestId(`param-${slot}`);
    await row.getByRole('radio', { name: 'Fixed text' }).click();
    await row.getByRole('textbox').fill(value);
}

async function shoot(page: Page, name: string) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(SHOTS, `${name}-${scheme}.png`) });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

const ORDER = 'e2e_render_order';
const OTP = 'e2e_render_otp';

test.beforeAll(() => {
    // The number and its approved templates: an order update (text header,
    // formatted body, footer, link with a dynamic end, copy code, quick
    // reply) and an authentication template (one-time code).
    sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('E2E render', '${WABA}', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '${PHONE_ID}', '+1 555 0102', 'Messora Mağaza' FROM a RETURNING account_id)
        INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
        SELECT account_id, 'e2e-render-order', '${ORDER}', 'tr', 'UTILITY', 'APPROVED',
               '[{"type":"HEADER","format":"TEXT","text":"Sipariş {{1}}"},
                 {"type":"BODY","text":"Merhaba *{{1}}*, siparişiniz _yolda_.\\nTakip numarası: {{2}}"},
                 {"type":"FOOTER","text":"Messora Mağaza"},
                 {"type":"BUTTONS","buttons":[
                    {"type":"URL","text":"Takip et","url":"https://shop.example.com/track/{{1}}"},
                    {"type":"COPY_CODE","example":"KARGO10"},
                    {"type":"QUICK_REPLY","text":"Teşekkürler"}]}]'::jsonb
        FROM n
        UNION ALL
        SELECT account_id, 'e2e-render-otp', '${OTP}', 'en', 'AUTHENTICATION', 'APPROVED',
               '[{"type":"BODY","text":"*{{1}}* is your verification code.","add_security_recommendation":true},
                 {"type":"FOOTER","code_expiration_minutes":5},
                 {"type":"BUTTONS","buttons":[{"type":"OTP","otp_type":"COPY_CODE","text":"Copy code"}]}]'::jsonb
        FROM n;`);
});

test('a template sent from the inbox shows what the customer received', async ({
    page,
    context,
}) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const conversationId = seedConversation(
        `+9055${RUN}01`,
        'Elif Yılmaz',
        'Siparişim ne durumda?',
    );
    await signIn(page);
    await page.goto(`/inbox?c=${conversationId}`);
    await expect(page.getByTestId('thread-title')).toHaveText('Elif Yılmaz');

    // The order update: the name from the contact, the rest typed.
    await page.getByRole('tab', { name: 'Template' }).click();
    await page.getByRole('combobox', { name: 'Template' }).click();
    await page.getByRole('option', { name: new RegExp(ORDER) }).click();
    await fixed(page, 'header:1', '#1042');
    await page
        .getByTestId('param-body:1')
        .getByRole('radio', { name: 'Contact field' })
        .click();
    await page.getByRole('combobox', { name: 'Body {{1}}' }).click();
    await page.getByRole('option', { name: 'Full name' }).click();
    await fixed(page, 'body:2', 'TR-77881');
    await fixed(page, 'button:0', '1042');
    await fixed(page, 'coupon', 'KARGO10');
    await page.getByRole('button', { name: 'Send template' }).click();
    await expect
        .poll(() =>
            sql(`SELECT count(*) FROM messages m JOIN conversations c ON c.contact_id = m.contact_id
                 WHERE c.id = '${conversationId}' AND m.type = 'template'`),
        )
        .toBe('1');

    // The one-time code.
    await page.getByRole('tab', { name: 'Template' }).click();
    await page.getByRole('combobox', { name: 'Template' }).click();
    await page.getByRole('option', { name: new RegExp(OTP) }).click();
    await fixed(page, 'otp', '482913');
    await page.getByRole('button', { name: 'Send template' }).click();
    await expect
        .poll(() =>
            sql(`SELECT count(*) FROM messages m JOIN conversations c ON c.contact_id = m.contact_id
                 WHERE c.id = '${conversationId}' AND m.type = 'template'`),
        )
        .toBe('2');

    // What was queued: a snapshot taken at send time and a readable body.
    const stored = sql(`
        SELECT m.body || '|' || (m.template_snapshot ->> 'source') || '|' || (m.template_snapshot -> 'body' ->> 'text')
        FROM messages m JOIN conversations c ON c.contact_id = m.contact_id
        WHERE c.id = '${conversationId}' AND m.type = 'template' AND m.template_snapshot ->> 'name' = '${ORDER}'`);
    expect(stored).toBe(
        'Sipariş #1042|sent|Merhaba *Elif Yılmaz*, siparişiniz _yolda_.\nTakip numarası: TR-77881',
    );
    // The worker settles both (the seeded account cannot send); the
    // delivery receipt then arrives as it would from Meta.
    await expect
        .poll(
            () =>
                sql(`SELECT count(*) FROM messages m JOIN conversations c ON c.contact_id = m.contact_id
                     WHERE c.id = '${conversationId}' AND m.type = 'template' AND m.status IN ('pending', 'sending')`),
            { timeout: 30_000 },
        )
        .toBe('0');
    sql(`UPDATE messages m SET status = 'delivered', status_rank = 4, delivered_at = now(), error_code = NULL,
             error_title = NULL, updated_at = now()
         FROM conversations c WHERE c.contact_id = m.contact_id AND c.id = '${conversationId}' AND m.type = 'template';`);
    await page.reload();

    const order = page
        .getByTestId('message')
        .filter({ has: page.getByTestId('template-message') })
        .filter({ hasText: 'Sipariş #1042' });
    await expect(order.getByTestId('template-meta')).toHaveText(
        `Template · ${ORDER} · tr`,
    );
    await expect(order.getByTestId('template-header')).toHaveText(
        'Sipariş #1042',
    );
    const body = order.getByTestId('template-body');
    await expect(body).toHaveText(
        'Merhaba Elif Yılmaz, siparişiniz yolda.\nTakip numarası: TR-77881',
    );
    await expect(body.locator('strong')).toHaveText('Elif Yılmaz');
    await expect(body.locator('em')).toHaveText('yolda');
    await expect(order.getByTestId('template-footer')).toHaveText(
        'Messora Mağaza',
    );
    const buttons = order.getByTestId('template-button');
    await expect(buttons).toHaveCount(3);
    const link = order.getByRole('link', { name: 'Takip et' });
    await expect(link).toHaveAttribute(
        'href',
        'https://shop.example.com/track/1042',
    );
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(buttons.nth(2)).toHaveText('Teşekkürler');
    await expect(order.getByRole('img', { name: 'Delivered' })).toBeVisible();
    const copy = order.getByTestId('template-copy');
    await copy.click();
    await expect(copy).toHaveText('Copied');
    await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe('KARGO10');

    const otp = page
        .getByTestId('message')
        .filter({ has: page.getByTestId('template-message') })
        .filter({ hasText: '482913' });
    await expect(otp.getByTestId('template-meta')).toHaveText(
        `Template · ${OTP} · en`,
    );
    await expect(otp.getByTestId('template-body').locator('strong')).toHaveText(
        '482913',
    );
    await expect(otp.getByTestId('template-footer')).toHaveText(
        'This code expires in 5 minutes.',
    );
    await otp.getByTestId('template-copy').click();
    await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe('482913');

    // The conversation list reads the summary, never "[template] name".
    const item = page.locator(
        `[data-testid="conversation-item"][href*="${conversationId}"]`,
    );
    await expect(item).toContainText('482913');
    await expect(item).not.toContainText('[template]');

    // The copy buttons read their label again after a moment.
    await expect(copy).toHaveText('Copy code');
    await expect(otp.getByTestId('template-copy')).toHaveText('Copy code');
    await page.mouse.move(0, 0);
    await shoot(page, 'inbox-sent-order-otp');
});

test('every template type, older messages and deleted templates render', async ({
    page,
    browser,
}) => {
    const conversationId = seedConversation(
        `+9055${RUN}02`,
        'Selin Kaya',
        'Kampanyalardan haberdar olmak istiyorum.',
    );
    const ends = Date.now() + 2 * 86_400_000 + 5.5 * 3_600_000;
    const snapshots: {
        minutes: number;
        body: string;
        snapshot?: unknown;
        payload?: unknown;
    }[] = [
        {
            // Image header, limited-time offer, copy code and link.
            minutes: 90,
            body: 'Merhaba Selin, tüm ürünlerde %25 indirim seni bekliyor.',
            snapshot: {
                version: 1,
                source: 'sent',
                name: 'yaz_indirimi',
                language: 'tr',
                category: 'MARKETING',
                header: {
                    format: 'IMAGE',
                    media: { link: 'https://cdn.example.com/yaz.jpg' },
                },
                limited_time_offer: {
                    text: 'Yaz indirimi!',
                    has_expiration: true,
                    expiration_time_ms: ends,
                },
                body: {
                    text: 'Merhaba *Selin*, tüm ürünlerde _%25 indirim_ seni bekliyor. ~%10~ değil, ```%25```!\nDetaylar: https://shop.example.com/yaz',
                    raw_text:
                        'Merhaba *{{1}}*, tüm ürünlerde _{{2}} indirim_ seni bekliyor. ~%10~ değil, ```{{2}}```!\nDetaylar: https://shop.example.com/yaz',
                    params: { '1': 'Selin', '2': '%25' },
                },
                buttons: [
                    { type: 'COPY_CODE', code: 'YAZ25' },
                    {
                        type: 'URL',
                        text: 'Alışverişe başla',
                        url: 'https://shop.example.com/yaz?c=YAZ25',
                    },
                ],
            },
        },
        {
            // Carousel.
            minutes: 80,
            body: 'Yeni sezon ürünlerimize göz atın.',
            snapshot: {
                version: 1,
                source: 'sent',
                name: 'yeni_sezon',
                language: 'tr',
                category: 'MARKETING',
                body: {
                    text: 'Yeni sezon ürünlerimize göz atın, *Selin*.',
                    raw_text: 'Yeni sezon ürünlerimize göz atın, *{{1}}*.',
                    params: { '1': 'Selin' },
                },
                cards: [1, 2, 3].map((k) => ({
                    header: {
                        format: 'IMAGE',
                        media: {
                            link: `https://cdn.example.com/urun-${k}.jpg`,
                        },
                    },
                    body: {
                        text: `Ürün ${k}: *${k * 250} TL*`,
                        raw_text: `Ürün ${k}: *{{1}} TL*`,
                        params: { '1': String(k * 250) },
                    },
                    buttons: [
                        {
                            type: 'URL',
                            text: 'İncele',
                            url: `https://shop.example.com/p/${k}`,
                        },
                        { type: 'QUICK_REPLY', text: 'İlgileniyorum' },
                    ],
                })),
            },
        },
        {
            // Document header, footer and a phone button.
            minutes: 70,
            body: 'Faturanız hazır',
            snapshot: {
                version: 1,
                source: 'sent',
                name: 'fatura_hazir',
                language: 'tr',
                category: 'UTILITY',
                header: {
                    format: 'DOCUMENT',
                    media: {
                        link: 'https://cdn.example.com/fatura-1042.pdf',
                        filename: 'fatura-1042.pdf',
                    },
                },
                body: {
                    text: 'Faturanız hazır. Tutar: *1.250,00 TL*',
                    raw_text: 'Faturanız hazır. Tutar: *{{1}}*',
                    params: { '1': '1.250,00 TL' },
                },
                footer: 'Sorularınız için bizi arayın',
                buttons: [
                    {
                        type: 'PHONE_NUMBER',
                        text: 'Müşteri hizmetleri',
                        phone_number: '+908501234567',
                    },
                ],
            },
        },
        {
            // Location header.
            minutes: 60,
            body: 'Mağazamız sizi bekliyor',
            snapshot: {
                version: 1,
                source: 'sent',
                name: 'magaza_konum',
                language: 'tr',
                category: 'UTILITY',
                header: {
                    format: 'LOCATION',
                    location: {
                        latitude: '41.0082',
                        longitude: '28.9784',
                        name: 'Messora Kadıköy',
                        address: 'Caferağa Mah. Moda Cad. 12, İstanbul',
                    },
                },
                body: {
                    text: 'Mağazamız sizi bekliyor, Selin.',
                    raw_text: 'Mağazamız sizi bekliyor, {{1}}.',
                    params: { '1': 'Selin' },
                },
                buttons: [{ type: 'QUICK_REPLY', text: 'Yol tarifi' }],
            },
        },
        {
            // Queued before snapshots: rebuilt from the current definition;
            // the header value was never stored, so it shows as a chip.
            minutes: 50,
            body: `[template] ${ORDER}`,
            payload: {
                type: 'template',
                template: {
                    name: ORDER,
                    language: { code: 'tr' },
                    components: [
                        {
                            type: 'body',
                            parameters: [
                                { type: 'text', text: 'Selin Kaya' },
                                { type: 'text', text: 'TR-55001' },
                            ],
                        },
                    ],
                },
            },
        },
        {
            // A template deleted since.
            minutes: 40,
            body: '[template] eski_kampanya',
        },
    ];
    for (const s of snapshots) {
        sql(`INSERT INTO messages (phone_number_id, contact_id, direction, type, body, payload, template_snapshot,
                                   status, status_rank, source, occurred_at, created_at, sent_at, read_at)
             SELECT phone_number_id, contact_id, 'outbound', 'template', $b$${s.body}$b$,
                    ${s.payload ? `$p$${JSON.stringify(s.payload)}$p$::jsonb` : `'{}'::jsonb`},
                    ${s.snapshot ? `$s$${JSON.stringify(s.snapshot)}$s$::jsonb` : 'NULL'},
                    'read', 5, 'campaign', now() - interval '${s.minutes} minutes',
                    now() - interval '${s.minutes} minutes', now() - interval '${s.minutes} minutes', now()
             FROM conversations WHERE id = '${conversationId}';`);
    }

    await signIn(page);
    await page.setViewportSize({ width: 1440, height: 2400 });
    await page.goto(`/inbox?c=${conversationId}`);
    await expect(page.getByTestId('thread-title')).toHaveText('Selin Kaya');
    const bubbles = page.getByTestId('template-message');
    await expect(bubbles).toHaveCount(6);

    const offer = bubbles.nth(0);
    await expect(offer.getByTestId('offer-expiry')).toHaveText(
        'Offer ends in 2 d 5 h',
    );
    await expect(offer.getByTestId('template-body').locator('s')).toHaveText(
        '%10',
    );
    await expect(
        offer.getByRole('link', { name: 'https://shop.example.com/yaz' }),
    ).toHaveAttribute('target', '_blank');
    await expect(offer.getByTestId('template-copy')).toHaveAttribute(
        'title',
        'YAZ25',
    );
    await expect(bubbles.nth(1).getByTestId('template-card')).toHaveCount(3);
    await expect(bubbles.nth(2)).toContainText('fatura-1042.pdf');
    await expect(bubbles.nth(2).getByTestId('template-footer')).toHaveText(
        'Sorularınız için bizi arayın',
    );
    await expect(bubbles.nth(3).getByTestId('preview-location')).toContainText(
        'Messora Kadıköy',
    );
    const older = bubbles.nth(4);
    await expect(older).toHaveAttribute(
        'data-template-source',
        'reconstructed',
    );
    await expect(older.getByTestId('template-body')).toContainText(
        'Merhaba Selin Kaya, siparişiniz yolda.',
    );
    await expect(
        older.getByTestId('template-header').locator('[data-unfilled]'),
    ).toHaveText('{{1}}');
    await expect(older.getByTestId('template-reconstructed')).toHaveText(
        'Some values are unknown',
    );
    const gone = bubbles.nth(5);
    await expect(gone).toHaveAttribute('data-template-missing', 'true');
    await expect(gone).toContainText('Template content not found');
    await expect(gone.getByTestId('template-meta')).toContainText(
        'eski_kampanya',
    );
    await expect(page.getByText('[template]')).toHaveCount(0);

    await page.mouse.move(0, 0);
    await shoot(page, 'inbox-template-types');

    // The same thread in Turkish: the agent's language is read when they
    // sign in, so a fresh session; switched back for the specs after this.
    sql(`UPDATE users SET locale = 'tr' WHERE email = '${AGENT.email}';`);
    const tr = await browser.newPage({
        viewport: { width: 1440, height: 2400 },
    });
    try {
        await signIn(tr, 'tr');
        await tr.goto(`/inbox?c=${conversationId}`);
        const trBubbles = tr.getByTestId('template-message');
        await expect(trBubbles.nth(5)).toContainText(
            'Şablon içeriği bulunamadı',
        );
        await expect(trBubbles.nth(0).getByTestId('template-meta')).toHaveText(
            'Şablon · yaz_indirimi · tr',
        );
        await tr.mouse.move(0, 0);
        await shoot(tr, 'inbox-template-types-tr');
    } finally {
        sql(`UPDATE users SET locale = 'en' WHERE email = '${AGENT.email}';`);
        await tr.close();
    }
});
