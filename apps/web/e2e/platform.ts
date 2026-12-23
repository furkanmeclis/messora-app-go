import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { totp } from './totp';

/**
 * Signs a platform admin in on the admin host (English) and returns the
 * account's e-mail. Each TOTP code works once, so one account signs in about
 * twice a minute; the stack has helper admins besides the main one
 * (E2E_ADMIN_HELPERS, scripts/e2e.sh), and this takes the first account with
 * `codes` unspent codes. A helper enrols its second factor on its first
 * sign-in. Pass `email` when the spec needs one particular account.
 */
export async function signInAdmin(
    page: Page,
    { email, codes = 1 }: { email?: string; codes?: number } = {},
): Promise<string> {
    const account =
        email ??
        adminAccounts().find((a) => freeSteps(a).length >= codes) ??
        PLATFORM.email;
    await page.goto(PLATFORM.adminUrl + '/login');
    await page.getByLabel('E-mail').fill(account);
    await page.getByLabel('Password', { exact: true }).fill(PLATFORM.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/(login\/verify|enroll)$/);
    if (page.url().endsWith('/enroll')) {
        await enrolAdmin(page, account);
        return account;
    }
    for (let attempt = 0; ; attempt++) {
        await page
            .getByLabel('Digit 1 of 6')
            .fill(await platformCode(page, account));
        await page.getByRole('button', { name: 'Verify' }).click();
        // The breadcrumbs are on every page of the panel, whatever its title.
        const ok = await page
            .getByTestId('admin-breadcrumbs')
            .waitFor({ timeout: 5_000 })
            .then(() => true)
            .catch(() => false);
        if (ok) return account;
        if (attempt > 1) throw new Error('platform admin sign-in failed');
    }
}

/** The mandatory second factor of a helper admin, on its first sign-in. */
async function enrolAdmin(page: Page, account: string): Promise<void> {
    await page.getByRole('button', { name: 'Show the QR code' }).click();
    const secret = await page
        .getByTestId('totp-secret')
        .getAttribute('data-secret');
    if (!secret) throw new Error(`no TOTP secret for ${account}`);
    // Owner-only: the shared temp directory is readable by others.
    writeFileSync(platformStateFile(account), JSON.stringify({ secret }), {
        mode: 0o600,
    });
    await page
        .getByLabel('Digit 1 of 6')
        .fill(await platformCode(page, account));
    await page.getByRole('button', { name: 'Turn on' }).click();
    await page.getByRole('link', { name: 'Continue to the panel' }).click();
    await page.getByTestId('admin-breadcrumbs').waitFor();
}

/** The main platform admin first, then the helpers of scripts/e2e.sh. */
function adminAccounts(): string[] {
    const helpers = Number(process.env.E2E_ADMIN_HELPERS ?? 0);
    return [
        PLATFORM.email,
        ...Array.from(
            { length: helpers },
            (_, i) => `admin-helper-${i + 1}@example.com`,
        ),
    ];
}

const STEP = 30_000;

function stepsFile(): string {
    return join(
        tmpdir(),
        `${process.env.E2E_PROJECT ?? 'messora-e2e'}-platform-totp-used.json`,
    );
}

/** The TOTP steps handed out, per account. */
function usedSteps(): Record<string, number[]> {
    try {
        return JSON.parse(readFileSync(stepsFile(), 'utf8')) as Record<
            string,
            number[]
        >;
    } catch {
        return {};
    }
}

/** The current and the next step, without those the account has spent. */
function freeSteps(account: string): number[] {
    const step = Math.floor(Date.now() / STEP);
    const used = usedSteps()[account] ?? [];
    return [step, step + 1].filter((s) => !used.includes(s));
}

/**
 * A TOTP code of a platform admin that the run has not used yet. The API
 * takes the codes of the current step and the ones next to it, each once,
 * so two sign-ins within a minute must not pick the same step: the steps
 * handed out are kept in a file (the specs run one at a time), and when
 * the current and the next step are both spent this waits for a new one.
 */
export async function platformCode(
    page: Page,
    account = PLATFORM.email,
): Promise<string> {
    for (;;) {
        const free = freeSteps(account)[0];
        if (free !== undefined) {
            const all = usedSteps();
            const recent = (all[account] ?? []).filter((s) => s >= free - 10);
            // Owner-only: the shared temp directory is readable by others.
            writeFileSync(
                stepsFile(),
                JSON.stringify({ ...all, [account]: [...recent, free] }),
                { mode: 0o600 },
            );
            return totp(platformSecret(account).secret, free * STEP);
        }
        await page.waitForTimeout(STEP - (Date.now() % STEP) + 500);
    }
}

/**
 * The platform admin of the E2E stack: scripts/e2e.sh creates it with
 * `messora admin create`; identity.spec.ts enrols its second factor and
 * leaves the secret in a file for the later specs.
 */
export const PLATFORM = {
    adminUrl: process.env.E2E_ADMIN_URL ?? 'http://admin.e2e.localhost:8090',
    platformUrl:
        process.env.E2E_PLATFORM_URL ?? 'http://app.e2e.localhost:8090',
    baseDomain: process.env.E2E_BASE_DOMAIN ?? 'e2e.localhost',
    mailpitUrl: process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:8097',
    email: process.env.E2E_ADMIN_EMAIL ?? 'pat@example.com',
    password: process.env.E2E_ADMIN_PASSWORD ?? 'Platform-keeper-2026-x',
};

/** The origin of a workspace sub-domain on the stack. */
export function workspaceUrl(slug: string): string {
    const port = new URL(PLATFORM.adminUrl).port;
    return `http://${slug}.${PLATFORM.baseDomain}${port ? ':' + port : ''}`;
}

export function platformStateFile(account = PLATFORM.email): string {
    const suffix = account === PLATFORM.email ? '' : `-${account}`;
    return join(
        tmpdir(),
        `${process.env.E2E_PROJECT ?? 'messora-e2e'}-platform-admin${suffix}.json`,
    );
}

/** The second factor identity.spec.ts (or signInAdmin, for a helper) set up. */
export function platformSecret(account = PLATFORM.email): { secret: string } {
    return JSON.parse(readFileSync(platformStateFile(account), 'utf8'));
}

type MailpitSummary = {
    ID: string;
    Subject: string;
    To: { Address: string }[];
};

/** Waits for an e-mail to `to` in the stack's mail catcher and returns its text. */
export async function waitForMail(
    to: string,
    subject: RegExp,
    timeoutMs = 30_000,
): Promise<string> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const res = await fetch(
            `${PLATFORM.mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
        );
        if (res.ok) {
            const body = (await res.json()) as { messages: MailpitSummary[] };
            const hit = body.messages.find((m) => subject.test(m.Subject));
            if (hit) {
                const msg = await fetch(
                    `${PLATFORM.mailpitUrl}/api/v1/message/${hit.ID}`,
                );
                const full = (await msg.json()) as { Text: string };
                return full.Text;
            }
        }
        await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`no e-mail to ${to} matching ${subject}`);
}
