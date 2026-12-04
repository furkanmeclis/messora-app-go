import { createHmac } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * Inbound e-mail into the platform support inbox. The admin
 * sets Resend's signing secret and API key and the TR signature (in the
 * rich-text editor); an e-mail to kvkk@ arrives through the signed
 * email.received webhook (the fake Resend API of the stack serves its
 * content); it is a KVKK ticket without a company; the admin opens the
 * sanitized original and answers in the editor; the answer leaves by
 * e-mail with the signature. With E2E_SHOTS=<dir> it saves light and dark
 * screenshots. Needs identity.spec.ts (the admin's second factor).
 */

const SHOTS = process.env.E2E_SHOTS;
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:8090';
const FAKE = process.env.E2E_PAYTR_URL ?? 'http://localhost:8099';
const SECRET =
    'whsec_' +
    Buffer.from('e2e-inbound-signing-secret-32b!!').toString('base64');
const TAG = String(Date.now()).slice(-6);
const SENDER = `ayse.${TAG}@example.com`;
const SUBJECT = `Kişisel verilerim hakkında ${TAG}`;

async function shoot(page: Page, name: string, fullPage = true) {
    if (!SHOTS) return;
    mkdirSync(SHOTS, { recursive: true });
    for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.waitForTimeout(400);
        await page.screenshot({
            path: join(SHOTS, `${name}-${scheme}.png`),
            fullPage,
        });
    }
    await page.emulateMedia({ colorScheme: 'light' });
}

/** Posts Resend's email.received webhook for id, signed like Svix. */
async function deliver(id: string, to: string) {
    const body = JSON.stringify({
        type: 'email.received',
        created_at: new Date().toISOString(),
        data: {
            email_id: id,
            from: `Ayşe Yılmaz <${SENDER}>`,
            to: [to],
            cc: [],
            bcc: [],
            subject: SUBJECT,
            attachments: [],
        },
    });
    const sid = `msg_${id}`;
    const ts = String(Math.floor(Date.now() / 1000));
    const key = Buffer.from(SECRET.slice('whsec_'.length), 'base64');
    const sig = createHmac('sha256', key)
        .update(`${sid}.${ts}.${body}`)
        .digest('base64');
    return fetch(`${BASE}/webhooks/resend/inbound`, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            'svix-id': sid,
            'svix-timestamp': ts,
            'svix-signature': `v1,${sig}`,
        },
        body,
    });
}

type Mail = { ID: string; Subject: string; To: { Address: string }[] };

async function mailHTML(to: string, subject: RegExp): Promise<string> {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
        const res = await fetch(
            `${PLATFORM.mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
        );
        const hit = ((await res.json()) as { messages: Mail[] }).messages.find(
            (m) => subject.test(m.Subject),
        );
        if (hit) {
            const full = (await (
                await fetch(`${PLATFORM.mailpitUrl}/api/v1/message/${hit.ID}`)
            ).json()) as { HTML: string };
            return full.HTML;
        }
        await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`no e-mail to ${to} matching ${subject}`);
}

test('an e-mail to kvkk@ becomes a KVKK ticket and the reply goes out by e-mail', async ({
    page,
}) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await signInAdmin(page);

    // Resend's secrets and the signature.
    await page.goto(PLATFORM.adminUrl + '/settings/support');
    const inbound = page.getByTestId('support-inbound');
    await expect(page.getByTestId('inbound-webhook-url')).toHaveValue(
        /\/webhooks\/resend\/inbound$/,
    );
    await page.getByTestId('inbound-secret').fill(SECRET);
    await page.getByTestId('inbound-api-key').fill('re_e2e_test_key');
    await page.getByTestId('inbound-save-secrets').click();
    await expect(inbound.getByText('Set', { exact: true })).toBeVisible();
    await page
        .getByTestId('signature-language')
        .getByRole('radio', { name: /Türkçe/ })
        .click();
    const sig = page.getByTestId('signature-tr-input');
    await sig.click();
    await sig.fill(
        '**Deniz Kaya**\nKVKK sorumlusu · [messora.tech](https://messora.tech)',
    );
    await expect(sig.locator('strong')).toHaveText('Deniz Kaya');
    await page.getByTestId('signature-save').click();
    await expect(
        page
            .getByText('Destek ayarları kaydedildi')
            .or(page.getByText('Support settings saved')),
    ).toBeVisible();
    await page.getByTestId('signature-preview-tr').click();
    await expect(page.getByTestId('signature-preview-frame')).toBeVisible();
    await shoot(page, 'signature-preview', false);
    await page.keyboard.press('Escape');
    await page.getByTestId('support-signature').scrollIntoViewIfNeeded();
    await shoot(page, 'signature-settings');

    // The e-mail: Resend holds it, then announces it.
    const id = `e2e-${TAG}`;
    const to = `kvkk@${PLATFORM.baseDomain}`;
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n').toString(
        'base64',
    );
    const stored = await fetch(`${FAKE}/resend-fake/emails`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            id,
            from: `Ayşe Yılmaz <${SENDER}>`,
            to: [to],
            subject: SUBJECT,
            message_id: `<${id}@mail.example.com>`,
            text: 'Merhaba,\n\nKVKK m. 11 kapsamında hakkımda tutulan verilerin dökümünü istiyorum.\n\nSaygılarımla,\nAyşe\n\nOn Mon, 1 Dec 2026 at 10:00, Eski <x@example.com> wrote:\n> eski yazışma',
            html: '<p>Merhaba,</p><p>KVKK m. 11 kapsamında <b>hakkımda tutulan verilerin</b> dökümünü istiyorum.</p><script>alert(1)</script><p>Saygılarımla,<br>Ayşe</p>',
            attachments: [
                {
                    filename: 'kimlik.pdf',
                    content_type: 'application/pdf',
                    content: pdf,
                },
            ],
        }),
    });
    expect(stored.status).toBe(201);
    const res = await deliver(id, to);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { status: string }).status).toBe('ticket');

    // The platform inbox: an e-mail ticket without a company.
    await page.goto(PLATFORM.adminUrl + '/tickets?status=all&source=email');
    const row = page.getByTestId('inbox-row').filter({ hasText: SUBJECT });
    await expect(row).toContainText(to);
    await expect(row).toContainText(SENDER);
    await shoot(page, 'inbox-email');
    await row.getByRole('link', { name: SUBJECT }).click();
    await expect(page.getByTestId('ticket-requester')).toContainText(SENDER);
    await expect(page.getByTestId('support-description')).toContainText(
        'dökümünü istiyorum',
    );
    await expect(page.getByTestId('support-description')).not.toContainText(
        'eski yazışma',
    );
    await expect(page.getByText('kimlik.pdf')).toBeVisible();
    await shoot(page, 'admin-inbound-ticket');
    await page.getByTestId('support-email-original').click();
    const frame = page.frameLocator('[data-testid="support-email-frame"]');
    await expect(frame.locator('b')).toHaveText('hakkımda tutulan verilerin');
    await expect(frame.locator('script')).toHaveCount(0);
    await shoot(page, 'admin-inbound-original', false);
    await page.keyboard.press('Escape');

    // The answer, written in the editor with a list and bold text.
    await expect(page.getByTestId('admin-email-reply-hint')).toContainText(
        SENDER,
    );
    const reply = page.getByTestId('admin-reply-body');
    await reply.fill(
        'Merhaba Ayşe Hanım,\n\nBaşvurunuz için teşekkürler:\n\n- Dökümünüz **ekte**\n- Pazarlama izninizi kaldırdık',
    );
    await expect(reply.locator('strong')).toHaveText('ekte');
    await expect(reply.locator('li')).toHaveCount(2);
    await page.getByTestId('admin-composer').scrollIntoViewIfNeeded();
    await shoot(page, 'editor-admin-reply', false);
    await page.getByTestId('admin-reply-send').click();
    await expect(
        page
            .getByTestId('support-message')
            .filter({ hasText: 'Pazarlama izninizi' }),
    ).toBeVisible();

    // The e-mail the sender gets: the reply, the ticket number, the signature.
    const html = await mailHTML(SENDER, new RegExp(`Re: .*\\[MSR-T-\\d+\\]`));
    expect(html).toContain('<strong>ekte</strong>');
    expect(html).toContain('Deniz Kaya');
    await page.setContent(html);
    await shoot(page, 'reply-email');
    expect(errors).toEqual([]);
});
