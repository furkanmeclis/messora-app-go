import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
    BASE,
    demo,
    fakeMetaSdk,
    inboundText,
    L,
    metaWebhook,
    msg,
    NO_PASSKEYS,
    q,
    runWizard,
    session,
    signUp,
    sql,
    statusUpdate,
    templateStatus,
    topPlan,
    wamid,
    type Lang,
} from './lib';

/**
 * Meta App Review screencasts (docs/META-APP-REVIEW.md): how Messora, as a
 * Tech Provider, uses each permission, from sign-up to disconnecting. The
 * stack's fake Meta stands in for Facebook (Embedded Signup popup, Graph
 * API); webhooks are signed with the app secret as Meta signs them.
 * A caption bar names the permission each part shows. Writes
 * meta-review-<lang>.mp4 (H.264) and the segment times to META_REVIEW_OUT.
 * `make meta-review-videos`.
 */

const OUT =
    process.env.META_REVIEW_OUT ??
    join(process.cwd(), 'e2e-content/out/meta-review');
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const SIZE = { width: 1280, height: 720 };
const BEAT = 1600; // a pause the viewer can follow
const ONLY = process.env.META_REVIEW_LANG;

const CAPTIONS = {
    intro: {
        tr: [
            'Messora — WhatsApp Business Platform (Tech Provider)',
            'Bir işletme Messora’ya kaydolur ve WhatsApp’ı Meta ile bağlar. Bu videoda istenen her izin kullanıldığı yerde gösterilir.',
        ],
        en: [
            'Messora — WhatsApp Business Platform (Tech Provider)',
            'A business signs up to Messora and connects WhatsApp with Meta. This video shows each requested permission where it is used.',
        ],
    },
    signup: {
        tr: [
            'Kayıt ve kurulum sihirbazı',
            'İşletme sahibi hesap açar, e-postasını doğrular ve kurulum sihirbazını tamamlar.',
        ],
        en: [
            'Sign-up and setup wizard',
            'The business owner signs up, verifies the e-mail address and goes through the setup wizard.',
        ],
    },
    signup_es: {
        tr: [
            'Embedded Signup · business_management',
            '“Meta ile bağlan”: Meta’nın Embedded Signup penceresinde işletme portföyü, WhatsApp Business hesabı ve numara seçilir; Messora dönen kodu işletme token’ına çevirir.',
        ],
        en: [
            'Embedded Signup · business_management',
            '“Connect with Meta”: in Meta’s Embedded Signup window the customer picks the business portfolio, WhatsApp Business account and number; Messora exchanges the returned code for a business token.',
        ],
    },
    waba: {
        tr: [
            'whatsapp_business_management',
            'Messora müşterinin WhatsApp Business hesabını okur, uygulamayı webhook’lara abone eder ve numarayı Cloud API’ye kaydeder. Numara, görünen ad ve kalite puanı panelde listelenir.',
        ],
        en: [
            'whatsapp_business_management',
            'Messora reads the customer’s WhatsApp Business account, subscribes the app to its webhooks and registers the number with the Cloud API. The number, display name and quality rating are listed in the panel.',
        ],
    },
    template: {
        tr: [
            'whatsapp_business_management · şablonlar',
            'İşletme bir mesaj şablonu oluşturur ve Meta’ya onaya gönderir. Onay sonucu message_template_status_update webhook’uyla gelir.',
        ],
        en: [
            'whatsapp_business_management · templates',
            'The business creates a message template and submits it to Meta for review. The result arrives with the message_template_status_update webhook.',
        ],
    },
    send: {
        tr: [
            'whatsapp_business_messaging · gönderim',
            'Ekip gelen kutusundan müşteriye onaylı şablonu gönderir (Cloud API /messages).',
        ],
        en: [
            'whatsapp_business_messaging · sending',
            'The team sends the approved template to a customer from the inbox (Cloud API /messages).',
        ],
    },
    status: {
        tr: [
            'whatsapp_business_messaging · durum webhook’ları',
            'Meta’nın gönderildi / teslim edildi / okundu bildirimleri webhook’la gelir ve mesajın yanında görünür.',
        ],
        en: [
            'whatsapp_business_messaging · status webhooks',
            'Meta’s sent / delivered / read updates arrive by webhook and show next to the message.',
        ],
    },
    receive: {
        tr: [
            'whatsapp_business_messaging · gelen mesaj ve yanıt',
            'Müşterinin yanıtı webhook’la gelen kutusuna düşer; 24 saatlik pencere açıldığı için ekip serbest metinle yanıt verir.',
        ],
        en: [
            'whatsapp_business_messaging · incoming message and reply',
            'The customer’s reply reaches the inbox by webhook; the 24-hour window is open, so the team answers with a free-form message.',
        ],
    },
    disconnect: {
        tr: [
            'Bağlantıyı kesme · business_management',
            'İşletme bağlantıyı istediği an keser: Messora webhook aboneliğini kaldırır ve hesaba erişimi bırakır; geçmiş mesajlar panelde kalır.',
        ],
        en: [
            'Disconnecting · business_management',
            'The business can disconnect at any time: Messora removes the webhook subscription and drops its access to the account; past messages stay in the panel.',
        ],
    },
    end: {
        tr: ['Teşekkürler', 'Messora — messora.tech'],
        en: ['Thank you', 'Messora — messora.tech'],
    },
} as const;
type Segment = keyof typeof CAPTIONS;

/** The caption bar: stays across navigations (localStorage + init script). */
const CAPTION_SCRIPT = `(() => {
  const draw = () => {
    let c; try { c = JSON.parse(localStorage.getItem('__review_caption') || 'null'); } catch { c = null; }
    let el = document.getElementById('__review_caption');
    if (!c) { el && el.remove(); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = '__review_caption';
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483647;pointer-events:none;' +
        'background:rgba(11,18,32,.92);color:#fff;border-radius:14px;padding:12px 18px;font:500 15px/1.4 Inter,system-ui,sans-serif;' +
        'box-shadow:0 10px 30px rgba(0,0,0,.35);border-left:6px solid #2DD4A7';
      (document.body || document.documentElement).appendChild(el);
    }
    el.innerHTML = '<div style="font-weight:700;font-size:16px;color:#2DD4A7;margin-bottom:2px"></div><div></div>';
    el.children[0].textContent = c[0];
    el.children[1].textContent = c[1];
  };
  window.__drawCaption = draw;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else draw();
  new MutationObserver(() => { if (!document.getElementById('__review_caption')) draw(); })
    .observe(document.documentElement, { childList: true, subtree: true });
})();`;

test.describe.configure({ mode: 'serial' });

for (const lang of ['tr', 'en'] as Lang[]) {
    test(`Meta App Review screencast (${lang})`, async ({
        browser,
        request,
    }) => {
        test.skip(!!ONLY && ONLY !== lang);
        mkdirSync(OUT, { recursive: true });
        const raw = join(OUT, `raw-${lang}`);
        const context = await browser.newContext({
            viewport: SIZE,
            recordVideo: { dir: raw, size: SIZE },
            colorScheme: 'light',
        });
        await context.addInitScript(CAPTION_SCRIPT);
        await context.addInitScript(NO_PASSKEYS);
        const page = await context.newPage();
        const t0 = Date.now();
        const times: {
            segment: Segment;
            title: string;
            start: number;
            end?: number;
        }[] = [];
        const caption = async (seg: Segment | null) => {
            const prev = times[times.length - 1];
            if (prev && prev.end === undefined)
                prev.end = (Date.now() - t0) / 1000;
            if (!seg) {
                await page
                    .evaluate(() => localStorage.removeItem('__review_caption'))
                    .catch(() => {});
                return;
            }
            const c = CAPTIONS[seg][lang];
            times.push({
                segment: seg,
                title: c[0],
                start: (Date.now() - t0) / 1000,
            });
            await page
                .evaluate(
                    (v) => {
                        localStorage.setItem(
                            '__review_caption',
                            JSON.stringify(v),
                        );
                        (
                            window as unknown as { __drawCaption?: () => void }
                        ).__drawCaption?.();
                    },
                    c as unknown as string[],
                )
                .catch(() => {});
        };
        const beat = (n = 1) => page.waitForTimeout(BEAT * n);
        const d = demo(lang, 1);
        const customer = d.customers[0]!;

        // ── Intro, sign-up, wizard ───────────────────────────────────
        await page.goto(BASE + '/signup');
        await caption('intro');
        await beat(3);
        await caption('signup');
        await signUp(page, d, 900);
        const s = await session(page);
        await page.goto('/welcome');
        await beat();
        await runWizard(page, lang, 900);
        topPlan(s.tenant);
        await beat();

        // ── Embedded Signup ──────────────────────────────────────────
        await fakeMetaSdk(page, d.waba, d.phone, 2500);
        await page.goto('/settings/meta');
        await caption('signup_es');
        await beat(2);
        await page.getByTestId('method-tech-provider').click();
        await expect(page.getByTestId('tech-provider-card')).toBeVisible();
        await beat(2);
        await page.getByTestId('tech-provider-card').scrollIntoViewIfNeeded();
        await page.getByTestId('tp-connect').click();
        await expect(page.getByTestId('tp-progress'))
            .toBeVisible({ timeout: 30_000 })
            .catch(() => {});
        await expect(page.getByTestId('tp-success')).toBeVisible({
            timeout: 60_000,
        });
        sql(
            `UPDATE phone_numbers SET verified_name = ${q(d.company)} WHERE phone_number_id = ${q(d.phone)};
             UPDATE whatsapp_accounts SET name = ${q(d.company)} WHERE waba_id = ${q(d.waba)};`,
            s.tenant,
        );
        await beat(2.5);

        // ── The account and its number ───────────────────────────────
        await caption('waba');
        await page.goto('/settings/phone-numbers');
        await expect(page.getByText(d.company).first()).toBeVisible();
        await beat(3.5);

        // ── A template, submitted and approved ───────────────────────
        await caption('template');
        await page.goto('/templates/new');
        const builder = page.getByTestId('template-builder');
        const tplName = lang === 'tr' ? 'siparis_kargoda' : 'order_shipped';
        await beat();
        // A utility template in the video's language.
        await page.locator('#tpl-category').click();
        await page
            .getByRole('option', {
                name: msg(lang, 'templates.categories.UTILITY'),
            })
            .click();
        await page.locator('#tpl-language').fill(lang);
        await expect(builder).toBeVisible();
        await page
            .locator('#tpl-name')
            .pressSequentially(tplName, { delay: 40 });
        await page
            .locator('#tpl-body')
            .pressSequentially(
                lang === 'tr'
                    ? 'Merhaba {{1}}, siparişiniz kargoya verildi. Takip numarası: {{2}}'
                    : 'Hi {{1}}, your order has been shipped. Tracking number: {{2}}',
                { delay: 25 },
            );
        await page
            .locator('[id="tpl-example-b:1"]')
            .fill(customer.name.split(' ')[0]!);
        await page.locator('[id="tpl-example-b:2"]').fill('TR-77881');
        await beat(1.5);
        await page.getByTestId('template-submit').click();
        await expect
            .poll(
                () =>
                    sql(
                        `SELECT count(*) FROM message_templates WHERE name = ${q(tplName)} AND tenant_id = ${q(s.tenant)}`,
                        s.tenant,
                    ),
                { timeout: 30_000 },
            )
            .not.toBe('0');
        await page
            .waitForURL((u) => !u.pathname.endsWith('/new'), {
                timeout: 20_000,
            })
            .catch(() => {});
        await page.goto('/templates');
        await expect(page.getByText(tplName).first()).toBeVisible();
        await beat(2);
        // Meta's review result, as its webhook delivers it (the fake's ids are not numeric).
        const metaId = String(7_200_000_000 + (lang === 'tr' ? 1 : 2));
        sql(
            `UPDATE message_templates SET meta_template_id = ${q(metaId)} WHERE name = ${q(tplName)} AND tenant_id = ${q(s.tenant)}`,
            s.tenant,
        );
        await metaWebhook(
            request,
            templateStatus(d, metaId, tplName, lang, 'APPROVED'),
        );
        await expect
            .poll(
                () =>
                    sql(
                        `SELECT status FROM message_templates WHERE name = ${q(tplName)} AND tenant_id = ${q(s.tenant)}`,
                        s.tenant,
                    ),
                { timeout: 30_000 },
            )
            .toBe('APPROVED');
        await page.reload();
        await beat(3);

        // ── A conversation: template out, statuses, reply in, answer ─
        // The customer is a contact (they wrote to the shop before; the
        // 24-hour window closed long ago).
        await metaWebhook(
            request,
            inboundText(
                d,
                customer.phone,
                customer.name,
                lang === 'tr'
                    ? 'Merhaba, sipariş verdim.'
                    : 'Hello, I placed an order.',
                wamid(),
                new Date(Date.now() - 3 * 86_400_000),
            ),
        );
        await expect
            .poll(
                () =>
                    sql(
                        `SELECT count(*) FROM conversations WHERE tenant_id = ${q(s.tenant)}`,
                        s.tenant,
                    ),
                { timeout: 30_000 },
            )
            .toBe('1');
        const conv = sql(
            `SELECT id FROM conversations WHERE tenant_id = ${q(s.tenant)} LIMIT 1`,
            s.tenant,
        );
        await caption('send');
        await page.goto(`/inbox?c=${conv}`);
        await expect(page.getByTestId('thread-title')).toHaveText(
            customer.name,
        );
        await beat(1.5);
        await page
            .getByRole('tab', { name: msg(lang, 'inbox.reply.template') })
            .click();
        await beat(0.6);
        await page
            .getByRole('combobox', { name: msg(lang, 'inbox.reply.template') })
            .click();
        await page.getByRole('option', { name: new RegExp(tplName) }).click();
        await beat();
        for (const [slot, value] of [
            ['body:1', customer.name.split(' ')[0]!],
            ['body:2', 'TR-77881'],
        ] as const) {
            const row = page.getByTestId(`param-${slot}`);
            await row
                .getByRole('radio', { name: msg(lang, 'params.modes.text') })
                .click()
                .catch(() => {});
            await row
                .getByRole('textbox')
                .fill(value)
                .catch(() => {});
        }
        await beat();
        await page
            .getByRole('button', {
                name: msg(lang, 'inbox.reply.sendTemplate'),
            })
            .click();
        await expect
            .poll(
                () =>
                    sql(
                        `SELECT coalesce(max(wamid), '') FROM messages WHERE type = 'template' AND wamid IS NOT NULL AND tenant_id = ${q(s.tenant)}`,
                        s.tenant,
                    ),
                { timeout: 30_000 },
            )
            .not.toBe('');
        const out = sql(
            `SELECT wamid FROM messages WHERE type = 'template' AND tenant_id = ${q(s.tenant)} ORDER BY created_at DESC LIMIT 1`,
            s.tenant,
        );
        await beat(1.5);

        await caption('status');
        for (const st of ['sent', 'delivered', 'read']) {
            await metaWebhook(
                request,
                statusUpdate(d, out, st, customer.phone),
            );
            await beat(1.4);
        }
        await beat(1.5);

        await caption('receive');
        await metaWebhook(
            request,
            inboundText(
                d,
                customer.phone,
                customer.name,
                lang === 'tr'
                    ? 'Teşekkürler! Ne zaman teslim edilir?'
                    : 'Thanks! When will it be delivered?',
                wamid(),
            ),
        );
        await expect(
            page
                .getByTestId('thread')
                .getByText(
                    lang === 'tr'
                        ? 'Teşekkürler! Ne zaman teslim edilir?'
                        : 'Thanks! When will it be delivered?',
                ),
        ).toBeVisible({ timeout: 30_000 });
        await beat(1.5);
        await page
            .getByRole('tab', { name: msg(lang, 'inbox.reply.message') })
            .click();
        await page
            .locator('#reply')
            .pressSequentially(
                lang === 'tr'
                    ? 'Yarın teslim edilecek. İyi günler!'
                    : 'It will be delivered tomorrow. Have a nice day!',
                { delay: 35 },
            );
        await beat(0.6);
        await page
            .getByRole('button', {
                name: msg(lang, 'inbox.reply.send'),
                exact: true,
            })
            .click();
        await expect
            .poll(
                () =>
                    sql(
                        `SELECT count(*) FROM messages WHERE type = 'text' AND direction = 'outbound' AND wamid IS NOT NULL AND tenant_id = ${q(s.tenant)}`,
                        s.tenant,
                    ),
                { timeout: 30_000 },
            )
            .toBe('1');
        const reply = sql(
            `SELECT wamid FROM messages WHERE type = 'text' AND direction = 'outbound' AND tenant_id = ${q(s.tenant)} ORDER BY created_at DESC LIMIT 1`,
            s.tenant,
        );
        for (const st of ['sent', 'delivered', 'read']) {
            await metaWebhook(
                request,
                statusUpdate(d, reply, st, customer.phone),
            );
            await beat(0.8);
        }
        await beat(2);

        // ── Disconnect ───────────────────────────────────────────────
        await caption('disconnect');
        await page.goto('/settings/meta');
        await page.getByTestId('method-tech-provider').click();
        const accounts = page.getByTestId('tp-accounts');
        await expect(accounts).toBeVisible();
        await beat(1.5);
        await accounts
            .getByRole('button', { name: L(lang, 'Disconnect') })
            .click();
        await beat();
        await page
            .getByRole('alertdialog')
            .getByRole('button', { name: L(lang, 'Disconnect') })
            .click();
        await expect
            .poll(
                () =>
                    sql(
                        `SELECT status FROM whatsapp_accounts WHERE waba_id = ${q(d.waba)}`,
                        s.tenant,
                    ),
                { timeout: 30_000 },
            )
            .toBe('disabled');
        await accounts.scrollIntoViewIfNeeded();
        await beat(3);
        await caption('end');
        await beat(2.5);
        await caption(null);

        const video = page.video();
        await context.close();
        const webm = await video!.path();
        const mp4 = join(OUT, `meta-review-${lang}.mp4`);
        execFileSync(FFMPEG, [
            '-y',
            '-loglevel',
            'error',
            '-i',
            webm,
            '-c:v',
            'libx264',
            '-preset',
            'slow',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
            '-an',
            mp4,
        ]);
        rmSync(raw, { recursive: true, force: true });
        writeFileSync(
            join(OUT, `meta-review-${lang}.json`),
            JSON.stringify(
                { video: `meta-review-${lang}.mp4`, segments: times },
                null,
                2,
            ),
        );
    });
}

export type { Page };
