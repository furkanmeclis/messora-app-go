import { createHash, createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { en } from '../src/i18n/messages/en';
import { tr } from '../src/i18n/messages/tr';
import { PLATFORM, waitForMail } from '../e2e/platform';

/**
 * Helpers of the content generators (scripts/content.sh): the stack, the
 * panel's own words in both languages, a demo workspace set up through the
 * real sign-up and Embedded Signup (fake Meta), and its demo data.
 */

export type Lang = 'tr' | 'en';
export const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e-p14';
export const BASE = process.env.E2E_BASE_URL ?? 'http://app.e2e.localhost:8590';
const APP_SECRET = process.env.E2E_TP_APP_SECRET ?? '';

// ── Stack ──────────────────────────────────────────────────────────────────

export function compose(args: string[], input?: string): string {
    return execFileSync('docker', ['compose', '-p', PROJECT, ...args], {
        cwd: '../..',
        input,
        encoding: 'utf8',
        maxBuffer: 64 << 20,
    }).trim();
}

/** psql as the owner; with a tenant the row-level default tenant is set. */
export function sql(query: string, tenant?: string): string {
    const opts = tenant ? `PGOPTIONS="-c app.tenant_id=${tenant}" ` : '';
    return compose(
        [
            'exec',
            '-T',
            'postgres',
            'sh',
            '-c',
            `${opts}psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"`,
        ],
        query,
    );
}

export const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

// The panel's BFF: a request with the panel secret and a session token,
// run inside the web container (the edge proxy strips the secret, and
// session tokens are honoured only from the panel).
const BFF_SCRIPT = `
const fs = require('fs');
let secret = process.env.BFF_SHARED_SECRET || '';
if (!secret && process.env.MESSORA_SECRETS_FILE) {
  const m = fs.readFileSync(process.env.MESSORA_SECRETS_FILE, 'utf8').match(/^BFF_SHARED_SECRET=(.*)$/m);
  if (m) secret = m[1].trim().replace(/^['"]|['"]$/g, '');
}
const base = (process.env.MESSORA_API_INTERNAL_URL || 'http://messora-api:8080').replace(/\\/+$/, '');
let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', async () => {
  const r = JSON.parse(input);
  const h = { Accept: 'application/json', 'X-Messora-BFF': secret, 'X-Messora-Tenant-Host': r.host, Authorization: 'Bearer ' + r.token };
  let body;
  if (r.raw) { body = Buffer.from(r.raw, 'base64'); h['Content-Type'] = r.contentType; }
  else if (r.body !== undefined) { body = JSON.stringify(r.body); h['Content-Type'] = 'application/json'; }
  const res = await fetch(base + '/api/v1' + r.path, { method: r.method, headers: h, body });
  const text = await res.text();
  process.stdout.write(JSON.stringify({ status: res.status, text }));
});`;

export interface Session {
    token: string;
    host: string;
    tenant: string;
}

export function bff<T = unknown>(
    s: Session,
    method: string,
    path: string,
    body?: unknown,
    raw?: { data: Buffer; contentType: string },
): T {
    const out = compose(
        ['exec', '-T', 'messora-web', '/nodejs/bin/node', '-e', BFF_SCRIPT],
        JSON.stringify({
            token: s.token,
            host: s.host,
            method,
            path,
            body,
            raw: raw?.data.toString('base64'),
            contentType: raw?.contentType,
        }),
    );
    const r = JSON.parse(out) as { status: number; text: string };
    if (r.status >= 300)
        throw new Error(`${method} ${path}: ${r.status} ${r.text}`);
    const parsed = r.text ? JSON.parse(r.text) : {};
    return (parsed.data ?? parsed) as T;
}

/** The same, but never throws (seeding that may already exist). */
export function tryBff<T = unknown>(
    ...a: Parameters<typeof bff>
): T | undefined {
    try {
        return bff<T>(...a);
    } catch (e) {
        console.warn(String(e).slice(0, 400));
        return undefined;
    }
}

// ── The panel's words ──────────────────────────────────────────────────────

type Dict = Record<string, unknown>;
function flat(d: Dict, prefix = '', out = new Map<string, string>()) {
    for (const [k, v] of Object.entries(d)) {
        if (typeof v === 'string') out.set(prefix + k, v);
        else if (v && typeof v === 'object')
            flat(v as Dict, `${prefix}${k}.`, out);
    }
    return out;
}
const DICTS = { en: flat(en as Dict), tr: flat(tr as Dict) };

/** A message of the panel by key. */
export function msg(lang: Lang, key: string): string {
    const v = DICTS[lang].get(key);
    if (v === undefined) throw new Error(`no message ${key}`);
    return v;
}

/** The panel's text in lang for an English text (the first key with it). */
export function L(lang: Lang, english: string): string {
    if (lang === 'en') return english;
    for (const [k, v] of DICTS.en)
        if (v === english) return DICTS.tr.get(k) ?? english;
    throw new Error(`no message "${english}"`);
}

export const rx = (s: string) =>
    new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

// ── Demo people and data ───────────────────────────────────────────────────

export interface Demo {
    lang: Lang;
    owner: { name: string; email: string; password: string };
    teammate: { name: string; email: string };
    company: string;
    waba: string;
    phone: string; // phone number id
    customers: { name: string; phone: string; text: string }[];
}

const RUN = Date.now().toString(36);
// Fresh Meta ids per run (a WABA belongs to one workspace).
const IDS = String(Date.now() % 100_000_000).padStart(8, '0');

/** The demo of a language; another variant has its own people and Meta ids. */
export function demo(lang: Lang, variant = 0): Demo {
    const n = String((lang === 'tr' ? 1 : 2) + 2 * variant);
    const run = variant ? `${RUN}v${variant}` : RUN;
    const ids = { waba: `41${IDS}${n}01`, phone: `41${IDS}${n}11` };
    if (lang === 'tr')
        return {
            lang,
            owner: {
                name: 'Elif Yılmaz',
                email: `elif+${run}@example.com`,
                password: 'Lale-kozmetik-demo-41',
            },
            teammate: {
                name: 'Burak Demir',
                email: `burak+${run}@example.com`,
            },
            company: 'Lale Kozmetik',
            ...ids,
            customers: [
                {
                    name: 'Zeynep Kaya',
                    phone: '905550001101',
                    text: 'Merhaba, siparişim ne zaman kargoya verilir?',
                },
                {
                    name: 'Mehmet Arslan',
                    phone: '905550001102',
                    text: 'Nemlendirici kremin 50 ml boyu var mı?',
                },
                {
                    name: 'Ayşe Çelik',
                    phone: '905550001103',
                    text: 'Kampanya kodum çalışmıyor, yardımcı olur musunuz?',
                },
                {
                    name: 'Can Öztürk',
                    phone: '905550001104',
                    text: 'İade sürecini başlatmak istiyorum.',
                },
                {
                    name: 'Selin Aydın',
                    phone: '905550001105',
                    text: 'Mağazanız cumartesi kaçta açılıyor?',
                },
                {
                    name: 'Emre Şahin',
                    phone: '905550001106',
                    text: 'Faturamı e-postayla alabilir miyim?',
                },
                {
                    name: 'Deniz Koç',
                    phone: '905550001107',
                    text: 'Teşekkürler, ürün elime ulaştı!',
                },
                {
                    name: 'Gizem Yıldız',
                    phone: '905550001108',
                    text: 'Hassas cilt için hangi serumu önerirsiniz?',
                },
            ],
        };
    return {
        lang,
        owner: {
            name: 'Emma Clarke',
            email: `emma+${run}@example.com`,
            password: 'Northwind-studio-demo-62',
        },
        teammate: { name: 'Liam Turner', email: `liam+${run}@example.com` },
        company: 'Northwind Studio',
        ...ids,
        customers: [
            {
                name: 'Olivia Bennett',
                phone: '905550002101',
                text: 'Hi, when will my order be shipped?',
            },
            {
                name: 'Noah Hughes',
                phone: '905550002102',
                text: 'Do you have the desk lamp in black?',
            },
            {
                name: 'Ava Mitchell',
                phone: '905550002103',
                text: 'My discount code does not work, can you help?',
            },
            {
                name: 'James Walker',
                phone: '905550002104',
                text: 'I would like to return an item.',
            },
            {
                name: 'Sophie Wright',
                phone: '905550002105',
                text: 'What time does your studio open on Saturday?',
            },
            {
                name: 'Lucas Evans',
                phone: '905550002106',
                text: 'Can I get my invoice by e-mail?',
            },
            {
                name: 'Mia Roberts',
                phone: '905550002107',
                text: 'Thanks, the parcel arrived!',
            },
            {
                name: 'Ethan Green',
                phone: '905550002108',
                text: 'Which chair would you recommend for a small office?',
            },
        ],
    };
}

// ── Sign-up and sign-in ────────────────────────────────────────────────────

/** Sets the panel language before sign-in (the screens follow the cookie). */
export async function setLanguage(page: Page, lang: Lang) {
    const host = new URL(BASE).hostname;
    await page
        .context()
        .addCookies([
            { name: 'messora_locale', value: lang, domain: host, path: '/' },
        ]);
    // Screens without a session also follow the browser's language.
    await page.setExtraHTTPHeaders({
        'Accept-Language': lang === 'tr' ? 'tr-TR,tr;q=0.9' : 'en-GB,en;q=0.9',
    });
}

/**
 * No passkeys in the headless browser: the sign-in screen's passkey
 * autofill would only show an error.
 */
export const NO_PASSKEYS =
    'try { Object.defineProperty(window, "PublicKeyCredential", { value: undefined, configurable: true }); } catch {}';

export async function signUp(page: Page, d: Demo, pause = 0) {
    await setLanguage(page, d.lang);
    await page.goto(BASE + '/signup');
    const fill = async (label: string, v: string) => {
        const f = page.getByLabel(L(d.lang, label), { exact: true });
        if (pause) await f.pressSequentially(v, { delay: 35 });
        else await f.fill(v);
    };
    await fill('Full name', d.owner.name);
    await fill('Work e-mail', d.owner.email);
    await fill('Password', d.owner.password);
    await fill('Company name', d.company);
    await page.getByRole('checkbox').first().click();
    if (pause) await page.waitForTimeout(pause);
    await page
        .getByRole('button', { name: L(d.lang, 'Create account') })
        .click();
    const text = await waitForMail(
        d.owner.email,
        /confirm|verify|doğrula|onayla/i,
        60_000,
    );
    const link =
        /https?:\/\/\S+\/verify-email\?token=msv_[A-Za-z0-9_-]+\S*/.exec(
            text,
        )?.[0];
    expect(link, 'verification link').toBeTruthy();
    if (pause) await page.waitForTimeout(pause);
    const u = new URL(link!);
    await page.goto(BASE + u.pathname + u.search);
    if (pause) await page.waitForTimeout(pause);
    await signIn(page, d);
}

export async function signIn(page: Page, d: Demo) {
    await setLanguage(page, d.lang);
    await page.goto(BASE + '/login');
    await page
        .getByLabel(L(d.lang, 'E-mail'), { exact: true })
        .fill(d.owner.email);
    await page
        .getByLabel(L(d.lang, 'Password'), { exact: true })
        .fill(d.owner.password);
    await page.getByRole('button', { name: L(d.lang, 'Sign in') }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** The session of the signed-in owner, for the panel's API. */
export async function session(page: Page): Promise<Session> {
    const cookies = await page.context().cookies(BASE);
    const c = cookies.find((x) => /session/i.test(x.name) && x.httpOnly);
    if (!c)
        throw new Error(
            'no session cookie: ' + cookies.map((x) => x.name).join(','),
        );
    const host = new URL(BASE).host;
    const me = bff<{ tenant?: { id: string } }>(
        { token: c.value, host, tenant: '' },
        'GET',
        '/me',
    );
    return { token: c.value, host, tenant: me.tenant!.id };
}

/** Every module on (the pro plan plus the enterprise features but own addresses). */
export function topPlan(tenant: string) {
    sql(
        `UPDATE tenants SET plan_key = 'pro', plan_overrides = jsonb_build_object('features',
           (SELECT jsonb_object_agg(k, true) FROM plans, jsonb_object_keys(features) k
            WHERE plans.key = 'enterprise' AND k <> 'custom_domain'))
         WHERE id = ${q(tenant)};
         INSERT INTO message_wallets (balance_micros) VALUES (1500000000)
         ON CONFLICT (tenant_id) DO UPDATE SET balance_micros = 1500000000;
         INSERT INTO message_wallet_entries (kind, amount_micros, balance_after, note) VALUES ('top_up', 1500000000, 1500000000, '');
         INSERT INTO settings (key, value) VALUES ('ai', '{"enabled": true}')
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = settings.value || '{"enabled": true}';`,
        tenant,
    );
}

/** Installs the extensions the demo shows, through the panel's API. */
export function installExtensions(s: Session, lang: Lang) {
    for (const key of [
        'mcp', // the assistant needs it
        'ai-agents',
        'ai-assistant',
        'ai-knowledge',
        'departments',
        'public-api',
        'webhooks',
    ]) {
        const { privacy } = bff<{ privacy: { version: number } }>(
            s,
            'GET',
            `/extensions/${key}`,
        );
        tryBff(s, 'POST', `/extensions/${key}/installation`, {
            accept_privacy: true,
            privacy_version: privacy.version,
            content_language: lang,
        });
    }
}

/**
 * Goes through the setup wizard from its first step: the sector (retail),
 * the language, and every other step with its default.
 */
export async function runWizard(
    page: Page,
    lang: Lang,
    pause = 0,
    onSector?: () => Promise<void>,
) {
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const ready = async (name: string) => {
        const b = button(name);
        return (
            (await b.isVisible().catch(() => false)) &&
            (await b.isEnabled().catch(() => false))
        );
    };
    // WhatsApp is connected later, on its own page.
    await button(msg(lang, 'wizard.skip')).click();
    const sector = page.getByTestId('sector-retail');
    await sector.click();
    if (pause) await page.waitForTimeout(pause);
    await onSector?.();
    const finish = msg(lang, 'wizard.finish');
    for (let i = 0; i < 40 && !(await ready(finish)); i++) {
        const next = msg(lang, 'common.continue');
        if (await ready(next)) {
            if (pause) await page.waitForTimeout(pause);
            await button(next).click();
        }
        await page.waitForTimeout(500);
    }
    if (pause) await page.waitForTimeout(pause);
    await button(finish).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/welcome'));
}

// ── Meta: the fake SDK, signed webhooks ────────────────────────────────────

/** The stand-in for Meta's SDK and its Embedded Signup popup. */
export async function fakeMetaSdk(
    page: Page,
    waba: string,
    phone: string,
    delay = 0,
) {
    await page.route('https://connect.facebook.net/**', (route) =>
        route.fulfill({
            contentType: 'application/javascript',
            body: `
                window.FB = {
                    init(o) { window.__fbInit = o; },
                    login(cb, opts) {
                        const f = document.createElement('iframe');
                        f.style.display = 'none';
                        f.src = 'https://www.facebook.com/e2e-embedded-signup';
                        f.onload = () => setTimeout(() => cb({ status: 'connected', authResponse: { code: 'e2e-es.${waba}.${phone}' } }), ${delay});
                        document.body.appendChild(f);
                    },
                };
                setTimeout(() => window.fbAsyncInit && window.fbAsyncInit(), 0);`,
        }),
    );
    await page.route('https://www.facebook.com/e2e-embedded-signup', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><script>
                parent.postMessage(JSON.stringify({
                    type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', version: 4,
                    data: { phone_number_id: '${phone}', waba_id: '${waba}', business_id: '410000000099' },
                }), '*');
            </script>`,
        }),
    );
}

/** A webhook event as Meta sends it, signed with the app secret. */
export async function metaWebhook(
    request: APIRequestContext,
    payload: unknown,
) {
    const body = JSON.stringify(payload);
    const sig =
        'sha256=' + createHmac('sha256', APP_SECRET).update(body).digest('hex');
    const res = await request.post(BASE + '/webhooks/meta/tp', {
        data: body,
        headers: {
            'Content-Type': 'application/json',
            'X-Hub-Signature-256': sig,
        },
    });
    expect(res.status(), await res.text()).toBe(200);
}

const entry = (waba: string, field: string, value: unknown) => ({
    object: 'whatsapp_business_account',
    entry: [{ id: waba, changes: [{ field, value }] }],
});

export function inboundText(
    d: Demo,
    from: string,
    name: string,
    text: string,
    wamid: string,
    at = new Date(),
) {
    return entry(d.waba, 'messages', {
        messaging_product: 'whatsapp',
        metadata: {
            display_phone_number: '905550000000',
            phone_number_id: d.phone,
        },
        contacts: [{ wa_id: from, profile: { name } }],
        messages: [
            {
                from,
                id: wamid,
                timestamp: String(Math.floor(at.getTime() / 1000)),
                type: 'text',
                text: { body: text },
            },
        ],
    });
}

export function statusUpdate(
    d: Demo,
    wamid: string,
    status: string,
    to: string,
) {
    return entry(d.waba, 'messages', {
        messaging_product: 'whatsapp',
        metadata: {
            display_phone_number: '905550000000',
            phone_number_id: d.phone,
        },
        statuses: [
            {
                id: wamid,
                status,
                timestamp: String(Math.floor(Date.now() / 1000)),
                recipient_id: to,
                ...(status === 'sent'
                    ? {
                          pricing: {
                              billable: true,
                              pricing_model: 'PMP',
                              category: 'utility',
                              type: 'regular',
                          },
                      }
                    : {}),
            },
        ],
    });
}

export function templateStatus(
    d: Demo,
    metaId: string,
    name: string,
    language: string,
    event: string,
) {
    return {
        object: 'whatsapp_business_account',
        entry: [
            {
                id: d.waba,
                changes: [
                    {
                        field: 'message_template_status_update',
                        value: {
                            event,
                            message_template_id: Number(metaId),
                            message_template_name: name,
                            message_template_language: language,
                            reason: 'NONE',
                        },
                    },
                ],
            },
        ],
    };
}

export const wamid = () => `wamid.content-${randomBytes(8).toString('hex')}`;

// ── Seeding ────────────────────────────────────────────────────────────────

/** A team member with the role, sharing the owner's password. */
export function addTeammate(d: Demo, tenant: string, role = 'agent'): string {
    return (
        sql(
            `
        WITH u AS (INSERT INTO users (email, name, password_hash, email_verified_at, locale)
                   SELECT ${q(d.teammate.email)}, ${q(d.teammate.name)}, password_hash, now(), ${q(d.lang)}
                   FROM users WHERE email = ${q(d.owner.email)}
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id)
        SELECT u.id, r.id FROM u, roles r WHERE r.key = ${q(role)}
        ON CONFLICT DO NOTHING RETURNING user_id;`,
            tenant,
        ).split('\n')[0] ?? ''
    );
}

/** An approved template, as Meta's review and the sync leave it. */
export function approvedTemplate(
    tenant: string,
    account: string,
    name: string,
    language: string,
    category: string,
    components: unknown,
) {
    const id = String(7_000_000_000 + Math.floor(Math.random() * 1e9));
    sql(
        `INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
         VALUES (${q(account)}, ${q(id)}, ${q(name)}, ${q(language)}, ${q(category)}, 'APPROVED', ${q(JSON.stringify(components))}::jsonb)
         ON CONFLICT DO NOTHING;`,
        tenant,
    );
    return id;
}

/** A small PNG (a coloured card with a soft circle), for the library. */
export function demoPng(
    w: number,
    h: number,
    rgb: [number, number, number],
): Buffer {
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) {
        raw[y * (w * 3 + 1)] = 0;
        for (let x = 0; x < w; x++) {
            const dx = x - w * 0.62,
                dy = y - h * 0.45;
            const inCircle = dx * dx + dy * dy < (Math.min(w, h) * 0.28) ** 2;
            const f = inCircle ? 1.18 : 1 - (y / h) * 0.18;
            const o = y * (w * 3 + 1) + 1 + x * 3;
            raw[o] = Math.min(255, rgb[0] * f);
            raw[o + 1] = Math.min(255, rgb[1] * f);
            raw[o + 2] = Math.min(255, rgb[2] * f);
        }
    }
    const chunk = (type: string, data: Buffer) => {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length);
        const td = Buffer.concat([Buffer.from(type), data]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(td) >>> 0);
        return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

function crc32(b: Buffer): number {
    let c = ~0;
    for (const x of b) {
        c ^= x;
        for (let k = 0; k < 8; k++)
            c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    return ~c;
}

export const sha256 = (s: string) =>
    createHash('sha256').update(s).digest('hex');

export { PLATFORM };
