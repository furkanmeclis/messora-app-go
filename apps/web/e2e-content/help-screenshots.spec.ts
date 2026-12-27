import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import {
    addTeammate,
    approvedTemplate,
    bff,
    demo,
    demoPng,
    fakeMetaSdk,
    inboundText,
    installExtensions,
    L,
    metaWebhook,
    msg,
    q,
    runWizard,
    session,
    signUp,
    sql,
    topPlan,
    tryBff,
    wamid,
    type Demo,
    type Lang,
    type Session,
} from './lib';
import { enableAssistant } from './platform-setup';

/**
 * Help center screenshots (apps/website/src/assets/help/<lang>/<name>.webp):
 * a demo company per language, signed up through the real sign-up, set up
 * with the wizard, connected to WhatsApp with Embedded Signup (fake Meta)
 * and filled with invented demo data; then every page the articles show.
 * `make help-screenshots`. Names are referenced by the articles as
 * {{shot:<name>|caption}} (apps/website/src/lib/help.ts).
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '../../website/src/assets/help');
const sharp = createRequire(join(HERE, '../../website/package.json'))(
    'sharp',
) as (input: Buffer) => import('sharp').Sharp;
const ONLY = process.env.HELP_SHOTS_LANG; // tr | en, default both

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
    await enableAssistant(browser);
});

for (const lang of ['tr', 'en'] as Lang[]) {
    test.describe(lang, () => {
        // The sign-up takes the region (dates, clock) from the browser.
        test.use(
            lang === 'tr'
                ? { locale: 'tr-TR', timezoneId: 'Europe/Istanbul' }
                : { locale: 'en-GB', timezoneId: 'Europe/London' },
        );
        test(`help center screenshots (${lang})`, async ({ page, request }) => {
            test.skip(!!ONLY && ONLY !== lang);
            const d = demo(lang);
            const missing: string[] = [];
            const done: string[] = [];
            mkdirSync(join(OUT, lang), { recursive: true });

            /** Takes one shot; a failure is reported at the end, the rest go on. */
            const shot = async (name: string, prepare: () => Promise<void>) => {
                try {
                    await prepare();
                    await settle(page);
                    const png = await page.screenshot({
                        animations: 'disabled',
                    });
                    const webp = await sharp(png)
                        .webp({ quality: 82, effort: 6 })
                        .toBuffer();
                    writeFileSync(join(OUT, lang, `${name}.webp`), webp);
                    done.push(name);
                } catch (e) {
                    missing.push(`${name}: ${String(e).split('\n')[0]}`);
                    await page.keyboard.press('Escape').catch(() => {});
                } finally {
                    await unmark(page);
                }
            };

            // ── Sign-up and the wizard ─────────────────────────────────────
            await signUp(page, d);
            const s = await session(page);
            // The panel opens the wizard by itself.
            await page.waitForURL((u) => u.pathname.startsWith('/welcome'));
            await runWizard(page, lang, 0, async () => {
                await shot('wizard-industry', async () => {
                    await expect(
                        page.getByTestId('sector-guide'),
                    ).toBeVisible();
                    await mark(page.getByTestId('sector-retail'));
                });
            });
            topPlan(s.tenant);
            installExtensions(s, lang);

            // ── WhatsApp with Embedded Signup ──────────────────────────────
            await fakeMetaSdk(page, d.waba, d.phone, 600);
            await page.goto('/settings/meta');
            await chooseMeta(page);
            await shot('meta-connect', async () => {
                await expect(
                    page.getByTestId('tech-provider-card'),
                ).toBeVisible();
                await mark(page.getByTestId('tp-connect'));
            });
            await page.getByTestId('tp-connect').click();
            await expect(page.getByTestId('tp-success')).toBeVisible({
                timeout: 60_000,
            });
            // The fake names every number "E2E İşletme": the demo's name.
            sql(
                `UPDATE phone_numbers SET verified_name = ${q(d.company)} WHERE phone_number_id = ${q(d.phone)};
             UPDATE whatsapp_accounts SET name = ${q(d.company)} WHERE waba_id = ${q(d.waba)};`,
                s.tenant,
            );
            await shot('meta-connected', async () => {
                await page.reload();
                await chooseMeta(page);
                await expect(page.getByTestId('tp-accounts')).toBeVisible();
                await mark(page.getByTestId('tp-accounts'));
            });

            // ── Demo data ─────────────────────────────────────────────────
            const seed = await seedDemo(page, request, d, s);

            // The onboarding's sync writes Meta's name again: the demo's.
            sql(
                `UPDATE phone_numbers SET verified_name = ${q(d.company)} WHERE phone_number_id = ${q(d.phone)};`,
                s.tenant,
            );
            await shot('overview', async () => {
                await page.goto('/');
                await expect(page.getByTestId('ops-center')).toBeVisible();
            });
            await shot('phone-numbers', async () => {
                await page.goto('/settings/phone-numbers');
                await expect(page.getByText(d.company).first()).toBeVisible();
            });

            // ── Inbox ─────────────────────────────────────────────────────
            await shot('inbox', async () => {
                await page.goto(`/inbox?c=${seed.conversation}`);
                await expect(page.getByTestId('thread-title')).toHaveText(
                    d.customers[0]!.name,
                );
            });
            await shot('inbox-note', async () => {
                await page.goto(`/inbox?c=${seed.conversation}`);
                await page.getByTestId('composer-note').click();
                const box = page
                    .getByTestId('note-composer')
                    .getByRole('textbox');
                await box.fill(
                    lang === 'tr'
                        ? `@${d.teammate.name.split(' ')[0]} kargo takip numarasını sen paylaşır mısın?`
                        : `@${d.teammate.name.split(' ')[0]} could you share the tracking number?`,
                );
                await expect(
                    page.getByTestId('internal-note').first(),
                ).toBeVisible();
                await mark(page.getByTestId('note-composer'));
            });
            await shot('inbox-template', async () => {
                await page.goto(`/inbox?c=${seed.conversation2}`);
                await page
                    .getByRole('tab', { name: L(lang, 'Template') })
                    .click();
                await page
                    .getByRole('combobox', { name: L(lang, 'Template') })
                    .click();
                await page
                    .getByRole('option', {
                        name: new RegExp(seed.orderTemplate),
                    })
                    .click();
                await page.waitForTimeout(500);
            });

            // ── Contacts ──────────────────────────────────────────────────
            await shot('contacts', async () => {
                await page.goto('/contacts');
                await expect(
                    page.getByText(d.customers[1]!.name).first(),
                ).toBeVisible();
            });
            await shot('contacts-import', async () => {
                await page.goto('/contacts/import');
                await page.waitForLoadState('networkidle');
            });

            // ── Templates, campaigns, automations, offers, library ────────
            await shot('templates-list', async () => {
                await page.goto('/templates');
                await expect(
                    page.getByText(seed.orderTemplate).first(),
                ).toBeVisible();
            });
            await shot('template-builder', async () => {
                await page.goto('/templates/new');
                await page.waitForLoadState('networkidle');
                await fillTemplateBuilder(page, lang);
            });
            await shot('campaigns', async () => {
                await page.goto('/campaigns');
                await expect(
                    page.getByText(seed.campaignName).first(),
                ).toBeVisible();
            });
            await shot('campaign-new', async () => {
                await page.goto('/campaigns/new');
                await page.waitForLoadState('networkidle');
            });
            await shot('automation-canvas', async () => {
                await page.goto(`/automations/${seed.automation}`);
                await expect(
                    page.locator('.react-flow__node').first(),
                ).toBeVisible();
                await page.waitForTimeout(800);
            });
            await shot('offers', async () => {
                await page.goto('/templates/offers');
                await expect(
                    page.getByText(seed.offerTitle).first(),
                ).toBeVisible();
            });
            await shot('library', async () => {
                await page.goto('/library');
                await page.waitForLoadState('networkidle');
                await page.waitForTimeout(800);
            });

            // ── AI ────────────────────────────────────────────────────────
            await shot('ai-agents', async () => {
                await page.goto('/ai-profiles');
                await expect(page.getByText(seed.aiName).first()).toBeVisible();
            });

            // ── Workspace ─────────────────────────────────────────────────
            await shot('notifications', async () => {
                await page.goto('/');
                await page.getByTestId('notification-bell').click();
                await page.waitForTimeout(600);
            });
            await shot('notification-prefs', async () => {
                await page.goto('/settings/notifications');
                await page.waitForLoadState('networkidle');
            });
            await shot('search-palette', async () => {
                await page.goto('/');
                await page.keyboard.press('ControlOrMeta+k');
                const box = page.getByRole('dialog').getByRole('combobox');
                await box.fill(d.customers[0]!.name.split(' ')[0]!);
                await page.waitForTimeout(1500);
            });
            await shot('support-new', async () => {
                await page.goto('/support/new?from=%2Fcampaigns');
                await page.waitForLoadState('networkidle');
            });
            await shot('help-menu', async () => {
                await page.goto('/');
                await page.getByTestId('help-menu').click();
                await expect(page.getByTestId('help-center')).toBeVisible();
            });
            await shot('settings', async () => {
                await page.goto('/settings');
                await page.waitForLoadState('networkidle');
            });
            await shot('roles', async () => {
                await page.goto('/settings/team');
                await expect(
                    page.getByText(d.teammate.name).first(),
                ).toBeVisible();
            });

            // ── Developers ────────────────────────────────────────────────
            await shot('api-keys', async () => {
                await page.goto('/settings/api-keys');
                await expect(
                    page.getByText(seed.apiKeyName).first(),
                ).toBeVisible();
            });
            await shot('webhooks', async () => {
                await page.goto('/settings/webhooks');
                await expect(
                    page.getByText('example.com').first(),
                ).toBeVisible();
            });
            await shot('connected-apps', async () => {
                await page.goto('/settings/connected-apps');
                await page.waitForLoadState('networkidle');
            });

            // ── Account ───────────────────────────────────────────────────
            await shot('security', async () => {
                await page.goto('/account/security');
                await page.waitForLoadState('networkidle');
            });
            await shot('billing', async () => {
                await page.goto('/settings/billing');
                await page.waitForLoadState('networkidle');
            });

            // Last: the assistant stays open beside every page that follows.
            await shot('assistant', async () => {
                await page.goto('/');
                await page.getByTestId('topbar-assistant').click();
                const sheet = page.getByTestId('assistant-sheet');
                await expect(sheet).toBeVisible();
                await expect(
                    sheet.getByTestId('assistant-suggestion').first(),
                ).toBeVisible();
                await sheet
                    .getByTestId('assistant-input')
                    .fill(
                        lang === 'tr'
                            ? 'Bu hafta yazan ve henüz yanıt bekleyen müşterileri listele'
                            : 'List the customers who wrote this week and still wait for an answer',
                    );
            });

            console.log(`[${lang}] shots: ${done.length}`);
            expect(missing, `missing shots (${lang})`).toEqual([]);
        });
    });
}

/** Chooses "Connect with Meta" where the page offers more than one way. */
async function chooseMeta(page: Page) {
    const method = page.getByTestId('method-tech-provider');
    const card = page.getByTestId('tech-provider-card');
    await expect(method.or(card).first()).toBeVisible();
    if (await method.isVisible()) await method.click();
}

/** Waits for the page to be still: fonts, network, no toasts or overlays. */
async function settle(page: Page) {
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({
        content: `[data-sonner-toaster], nextjs-portal, [data-nextjs-toast] { display: none !important; }
                  *, *::before, *::after { caret-color: transparent !important; }`,
    });
    await page.waitForTimeout(500);
}

/** A subtle outline on the element an article talks about. */
async function mark(loc: import('@playwright/test').Locator) {
    await loc.first().evaluate((el) => {
        (el as HTMLElement).dataset.helpMark = '1';
        Object.assign((el as HTMLElement).style, {
            outline: '3px solid rgba(59, 76, 202, .75)',
            outlineOffset: '3px',
            borderRadius: getComputedStyle(el).borderRadius || '10px',
        });
    });
}

async function unmark(page: Page) {
    await page
        .evaluate(() => {
            for (const el of document.querySelectorAll<HTMLElement>(
                '[data-help-mark]',
            )) {
                el.style.outline = '';
                el.style.outlineOffset = '';
                delete el.dataset.helpMark;
            }
        })
        .catch(() => {});
}

async function fillTemplateBuilder(page: Page, lang: Lang) {
    const tr = lang === 'tr';
    await page
        .locator('#tpl-name')
        .fill(tr ? 'kargo_bildirimi' : 'shipping_update');
    await page
        .locator('#tpl-body')
        .fill(
            tr
                ? 'Merhaba {{1}}, {{2}} numaralı siparişiniz kargoya verildi. Takip için aşağıdaki düğmeyi kullanabilirsiniz.'
                : 'Hi {{1}}, your order {{2}} has been shipped. Use the button below to track it.',
        );
    await page.locator('[id="tpl-example-b:1"]').fill(tr ? 'Zeynep' : 'Olivia');
    await page.locator('[id="tpl-example-b:2"]').fill('1042');
    await page.evaluate(() =>
        (document.activeElement as HTMLElement | null)?.blur(),
    );
    await page.locator('#tpl-category').click();
    await page
        .getByRole('option', {
            name: msg(lang, 'templates.categories.UTILITY'),
        })
        .click();
    await page.locator('#tpl-language').click();
    await page
        .getByRole('option', { name: tr ? 'Türkçe' : 'English', exact: true })
        .click();
    await page.locator('#tpl-name').scrollIntoViewIfNeeded();
    await page.evaluate(() => {
        for (const el of document.querySelectorAll<HTMLElement>('main, main *'))
            if (el.scrollTop > 0) el.scrollTop = 0;
        window.scrollTo(0, 0);
    });
    await page.waitForTimeout(600);
    await mark(page.getByTestId('template-preview'));
}

interface Seeded {
    conversation: string;
    conversation2: string;
    orderTemplate: string;
    campaignName: string;
    automation: string;
    offerTitle: string;
    aiName: string;
    apiKeyName: string;
}

/** Invented demo data, the same shape in both languages. */
async function seedDemo(
    page: Page,
    request: import('@playwright/test').APIRequestContext,
    d: Demo,
    s: Session,
): Promise<Seeded> {
    const tr = d.lang === 'tr';
    const t = s.tenant;
    const mateId = addTeammate(d, t);

    // Customers write in: contacts and conversations through Meta's webhook.
    const minutes = [4, 11, 26, 47, 75, 130, 210, 320];
    for (const [i, c] of d.customers.entries()) {
        await metaWebhook(
            request,
            inboundText(
                d,
                c.phone,
                c.name,
                c.text,
                wamid(),
                new Date(Date.now() - minutes[i]! * 60_000),
            ),
        );
    }
    await expect
        .poll(
            () =>
                sql(
                    `SELECT count(*) FROM conversations WHERE tenant_id = ${q(t)}`,
                    t,
                ),
            { timeout: 30_000 },
        )
        .toBe(String(d.customers.length));

    // More contacts, with tags.
    const extra = tr
        ? [
              'Hakan Polat',
              'Ebru Kılıç',
              'Oğuz Erdem',
              'Nazlı Güneş',
              'Serkan Uçar',
              'Pınar Aksoy',
              'Tolga Bulut',
              'Melis Karaca',
          ]
        : [
              'Grace Hall',
              'Henry Scott',
              'Chloe Adams',
              'Jack Baker',
              'Lily Nelson',
              'Oscar Carter',
              'Ella Morgan',
              'Leo Parker',
          ];
    const tags = tr
        ? ['VIP', 'Yeni müşteri', 'Kampanya']
        : ['VIP', 'New customer', 'Campaign'];
    for (const [i, name] of extra.entries()) {
        tryBff(s, 'POST', '/contacts', {
            phone: `+90555000${tr ? '3' : '4'}${String(100 + i)}`,
            name,
            email: `${name
                .split(' ')[0]!
                .toLowerCase()
                .normalize('NFD')
                .replace(/[^a-z]/g, '')}@example.com`,
            tags: [tags[i % 3]!],
        });
    }
    const contacts = bff<{ id: string; name: string }[]>(
        s,
        'GET',
        '/contacts?limit=50',
    );
    for (const [i, c] of contacts.entries()) {
        if (i % 2 === 0)
            tryBff(s, 'PATCH', `/contacts/${c.id}`, { tags: [tags[i % 3]!] });
    }

    // Approved templates on the connected number.
    const account = sql(
        `SELECT id FROM whatsapp_accounts WHERE waba_id = ${q(d.waba)}`,
        t,
    );
    const orderTemplate = tr ? 'siparis_kargoda' : 'order_shipped';
    approvedTemplate(t, account, orderTemplate, d.lang, 'UTILITY', [
        {
            type: 'HEADER',
            format: 'TEXT',
            text: tr ? 'Siparişiniz yolda' : 'Your order is on its way',
        },
        {
            type: 'BODY',
            text: tr
                ? 'Merhaba {{1}}, {{2}} numaralı siparişiniz kargoya verildi.'
                : 'Hi {{1}}, your order {{2}} has been shipped.',
            example: { body_text: [[tr ? 'Zeynep' : 'Olivia', '1042']] },
        },
        { type: 'FOOTER', text: d.company },
        {
            type: 'BUTTONS',
            buttons: [
                { type: 'QUICK_REPLY', text: tr ? 'Teşekkürler' : 'Thank you' },
            ],
        },
    ]);
    const promo = tr ? 'bahar_indirimi' : 'spring_sale';
    approvedTemplate(t, account, promo, d.lang, 'MARKETING', [
        {
            type: 'BODY',
            text: tr
                ? 'Merhaba {{1}}, bahar koleksiyonunda %20 indirim sizi bekliyor. Kod: BAHAR20'
                : 'Hi {{1}}, 20% off the spring collection is waiting for you. Code: SPRING20',
            example: { body_text: [[tr ? 'Zeynep' : 'Olivia']] },
        },
        {
            type: 'BUTTONS',
            buttons: [
                {
                    type: 'URL',
                    text: tr ? 'Alışverişe başla' : 'Shop now',
                    url: 'https://shop.example.com/spring',
                },
            ],
        },
    ]);
    approvedTemplate(
        t,
        account,
        tr ? 'randevu_hatirlatma' : 'appointment_reminder',
        d.lang,
        'UTILITY',
        [
            {
                type: 'BODY',
                text: tr
                    ? 'Merhaba {{1}}, yarın saat {{2}} randevunuzu hatırlatırız.'
                    : 'Hi {{1}}, a reminder of your appointment tomorrow at {{2}}.',
                example: { body_text: [[tr ? 'Zeynep' : 'Olivia', '14:30']] },
            },
        ],
    );
    sql(
        `INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
         VALUES (${q(account)}, '7100000001', ${q(tr ? 'yeni_urun_duyurusu' : 'new_product_launch')}, ${q(d.lang)}, 'MARKETING', 'PENDING',
                 '[{"type":"BODY","text":"${tr ? 'Yeni ürünümüz mağazada!' : 'Our new product is in store!'}"}]'::jsonb);`,
        t,
    );

    // Conversations: a reply, an assignment and notes.
    const convs = bff<{ id: string; contact: { name: string } }[]>(
        s,
        'GET',
        '/conversations?status=open&limit=20',
    );
    const byName = (n: string) =>
        convs.find((c) => c.contact?.name === n)?.id ?? convs[0]!.id;
    const conversation = byName(d.customers[0]!.name);
    const conversation2 = byName(d.customers[1]!.name);
    tryBff(s, 'POST', `/conversations/${conversation}/messages`, {
        type: 'text',
        text: {
            body: tr
                ? 'Merhaba Zeynep Hanım, siparişiniz bugün kargoya verilecek. Takip numarasını birazdan iletiyoruz.'
                : 'Hi Olivia, your order ships today. We will send the tracking number shortly.',
        },
    });
    tryBff(s, 'POST', `/conversations/${conversation}/notes`, {
        body: tr
            ? 'Müşteri hızlı teslimat istiyor, kargoya öncelik verildi.'
            : 'The customer asked for fast delivery; shipping prioritised.',
    });
    if (mateId) {
        tryBff(
            s,
            'PUT',
            `/conversations/${byName(d.customers[2]!.name)}/assignment`,
            { assignee_id: mateId },
        );
    }
    const me = bff<{ user: { id: string } }>(s, 'GET', '/me');
    tryBff(
        s,
        'PUT',
        `/conversations/${byName(d.customers[3]!.name)}/assignment`,
        { assignee_id: me.user.id },
    );

    // Notifications for the owner (as from the teammate and the system).
    sql(
        `INSERT INTO notifications (user_id, kind, category, title, body, link, created_at)
         SELECT ${q(me.user.id)}, k, c, t, b, l, now() - m * interval '1 minute' FROM (VALUES
           ('note.mention', 'inbox', 3, ${q(tr ? `${d.teammate.name} sizden bir notta bahsetti` : `${d.teammate.name} mentioned you in a note`)}, ${q(tr ? 'Kargo takip numarasını paylaşabilir misin?' : 'Could you share the tracking number?')}, '/inbox'),
           ('conversation.assigned', 'inbox', 9, ${q(tr ? `${d.customers[3]!.name} ile konuşma size atandı` : `The conversation with ${d.customers[3]!.name} was assigned to you`)}, '', '/inbox'),
           ('campaign.finished', 'campaigns', 40, ${q(tr ? 'Bahar indirimi kampanyası tamamlandı' : 'The spring sale campaign has finished')}, '', '/campaigns')
         ) v(k, c, m, t, b, l);`,
        t,
    );

    // A campaign (scheduled) to the VIP tag.
    const tag = bff<{ id: string; name: string }[]>(s, 'GET', '/tags').find(
        (x) => x.name === 'VIP',
    );
    const campaignName = tr ? 'Bahar indirimi — VIP' : 'Spring sale — VIP';
    const scheduled = tryBff<{ id: string }>(s, 'POST', '/campaigns', {
        name: campaignName,
        template_name: promo,
        template_language: d.lang,
        template_params: { body: ['{{contact.name}}'] },
        audience: tag ? { tag_id: tag.id } : { all: true },
    });
    if (scheduled)
        tryBff(s, 'POST', `/campaigns/${scheduled.id}/start`, {
            scheduled_at: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        });
    tryBff(s, 'POST', '/campaigns', {
        name: tr ? 'Kargo bilgilendirmesi' : 'Shipping update',
        template_name: orderTemplate,
        template_language: d.lang,
        template_params: { body: ['{{contact.name}}', '1042'] },
        audience: { all: true },
    });

    // An automation from the Market's ready automations (a content pack),
    // installed in the screenshot's language.
    const pack = bff<{ privacy: { version: string } }>(
        s,
        'GET',
        `/extensions/automation-welcome?lang=${d.lang}`,
    );
    const installed = bff<{ items: { kind: string; item_id: string }[] }>(
        s,
        'POST',
        '/extensions/automation-welcome/installation',
        {
            accept_privacy: true,
            privacy_version: pack.privacy.version,
            content_language: d.lang,
        },
    );
    const automation =
        installed.items.find((x) => x.kind === 'automation')?.item_id ?? '';

    // Library folders and images, and an offer using one.
    const campaigns = tr ? 'Kampanyalar' : 'Campaigns';
    const products = tr ? 'Ürünler' : 'Products';
    for (const path of [campaigns, products, tr ? 'Belgeler' : 'Documents'])
        tryBff(s, 'POST', '/library/folders', { path });
    const colours: [string, [number, number, number], string?][] = [
        [
            tr ? 'bahar-koleksiyonu.png' : 'spring-collection.png',
            [236, 154, 172],
        ],
        [tr ? 'yeni-serum.png' : 'new-lamp.png', [120, 170, 220], products],
        [tr ? 'magaza-vitrini.png' : 'studio-window.png', [150, 200, 160]],
        [tr ? 'kargo-kutusu.png' : 'parcel.png', [230, 196, 130], products],
        [tr ? 'hediye-seti.png' : 'gift-set.png', [190, 160, 225]],
        [
            tr ? 'indirim-afisi.png' : 'sale-poster.png',
            [245, 170, 120],
            campaigns,
        ],
    ];
    let firstAsset = '';
    for (const [name, rgb, folder = ''] of colours) {
        const a = tryBff<{ id: string }>(
            s,
            'POST',
            `/library/assets?filename=${encodeURIComponent(name)}&visibility=team&folder=${encodeURIComponent(folder)}`,
            undefined,
            {
                data: demoPng(800, 600, rgb),
                contentType: 'image/png',
            },
        );
        firstAsset ||= a?.id ?? '';
    }
    const offerTitle = tr
        ? 'Bahar koleksiyonunda %20 indirim'
        : '20% off the spring collection';
    tryBff(s, 'POST', '/offers', {
        title: offerTitle,
        description: tr
            ? 'Tüm bahar ürünlerinde geçerli, stoklarla sınırlı.'
            : 'On every spring item, while stocks last.',
        discount_text: '%20',
        product: tr ? 'Bahar koleksiyonu' : 'Spring collection',
        coupon_code: tr ? 'BAHAR20' : 'SPRING20',
        cta_url: 'https://shop.example.com/spring',
        starts_at: new Date().toISOString(),
        ends_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        ...(firstAsset ? { image_asset_id: firstAsset } : {}),
        status: 'scheduled',
    });
    tryBff(s, 'POST', '/offers', {
        title: tr ? 'Ücretsiz kargo haftası' : 'Free shipping week',
        description: tr
            ? '250 TL üzeri siparişlerde kargo bizden.'
            : 'Free shipping on orders over 250 TRY.',
        starts_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        ends_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        status: 'draft',
    });

    // An AI agent.
    const aiName = tr ? 'Lale Asistan' : 'Northwind Helper';
    tryBff(s, 'POST', '/ai/profiles', {
        name: aiName,
        system_prompt: tr
            ? 'Lale Kozmetik müşterilerine kibar ve kısa yanıt ver. Sipariş, kargo ve ürün sorularını yanıtla; emin olmadığında ekibe devret.'
            : 'Answer Northwind Studio customers politely and briefly. Handle orders, shipping and product questions; hand over to the team when unsure.',
        auto_reply: false,
    });

    // A webhook endpoint and an API key.
    tryBff(s, 'POST', '/webhook-endpoints', {
        url: 'https://example.com/webhooks/messora',
        description: tr ? 'CRM entegrasyonu' : 'CRM integration',
        event_types: ['message.received', 'message.status', 'contact.created'],
    });
    const apiKeyName = tr ? 'ERP entegrasyonu' : 'ERP integration';
    tryBff(s, 'POST', '/api-keys', {
        name: apiKeyName,
        scopes: ['contacts.read', 'contacts.create', 'messages.send'],
    });

    // Search sees the new records.
    await page.waitForTimeout(3000);
    return {
        conversation,
        conversation2,
        orderTemplate,
        campaignName,
        automation,
        offerTitle,
        aiName,
        apiKeyName,
    };
}
