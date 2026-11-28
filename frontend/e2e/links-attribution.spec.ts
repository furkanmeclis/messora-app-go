import { expect, test, type Page } from '@playwright/test';
import { PLATFORM, platformSecret, waitForMail } from './platform';
import { totp } from './totp';

/**
 * Phase 18 P13. (1) No broken links on the sign-in screens: every link on
 * them answers 200/30x (internal) or names an English page of the website
 * (messora.tech; scripts/check-links.mjs checks those against the built
 * site, E2E_SITE_LINKS=live requests them). (2) Attribution: the website's
 * utm_ and ft_ parameters on /signup reach the new workspace and show on the
 * admin panel's Acquisition page.
 */

const RUN = Date.now().toString(36);
const AUTH_PAGES = ['/login', '/signup', '/forgot-password'];
const TURKISH = /\/(gizlilik|kosullar|yasal|destek|kvkk-basvuru|iletisim)\b/;

async function linksOn(page: Page): Promise<string[]> {
    return page
        .locator('a[href]')
        .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
}

async function checkLinks(page: Page, origin: string, path: string) {
    await page.goto(origin + path);
    const hrefs = [...new Set(await linksOn(page))].filter((h) =>
        /^https?:/.test(h),
    );
    expect(hrefs.length, `links on ${path}`).toBeGreaterThan(1);
    for (const href of hrefs) {
        const u = new URL(href);
        if (u.origin === new URL(origin).origin) {
            const res = await page.request.get(href, { maxRedirects: 0 });
            expect(
                res.status(),
                `${path}: ${href} answers ${res.status()}`,
            ).toBeLessThan(400);
        } else if (u.hostname === 'messora.tech') {
            expect(u.pathname, `${path}: ${href} is English`).not.toMatch(
                TURKISH,
            );
            if (process.env.E2E_SITE_LINKS === 'live') {
                const res = await page.request.get(href, { maxRedirects: 0 });
                expect(res.status(), `${href}`).toBe(200);
            }
        }
    }
    return hrefs;
}

test('every link on the sign-in screens resolves, in both languages', async ({
    page,
    baseURL,
}) => {
    for (const origin of [PLATFORM.platformUrl, baseURL!]) {
        for (const path of AUTH_PAGES) await checkLinks(page, origin, path);
    }
    // The legal links follow the screen's language.
    await page.goto(PLATFORM.platformUrl + '/signup');
    await page.getByRole('button', { name: 'Türkçe' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
    let hrefs = await checkLinks(page, PLATFORM.platformUrl, '/signup');
    expect(hrefs).toContain('https://messora.tech/legal/privacy-policy');
    expect(hrefs).toContain('https://messora.tech/legal/terms');
    await page.getByRole('button', { name: 'English' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    hrefs = await checkLinks(page, PLATFORM.platformUrl, '/signup');
    expect(hrefs).toContain('https://messora.tech/en/legal/privacy-policy');
    expect(hrefs).toContain('https://messora.tech/en/legal/terms');
});

async function adminSignIn(page: Page) {
    await page.goto(PLATFORM.adminUrl + '/login');
    await page.getByLabel('E-mail').fill(PLATFORM.email);
    await page.getByLabel('Password', { exact: true }).fill(PLATFORM.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/login\/verify$/);
    // A code from the next step: an earlier spec may have used the current one.
    await page
        .getByLabel('Digit 1 of 6')
        .fill(totp(platformSecret().secret, Date.now() + 30_000));
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
}

test('a sign-up from the website keeps its first and last touch', async ({
    page,
}) => {
    const email = `utm+${RUN}@example.com`;
    const company = `Attribution ${RUN}`;
    const now = Date.now();
    const q = new URLSearchParams({
        utm_source: 'newsletter',
        utm_medium: 'email',
        utm_campaign: `nov-${RUN}`,
        lp: '/pricing',
        at: new Date(now - 3_600_000).toISOString(),
        ft_source: 'google',
        ft_medium: 'cpc',
        ft_campaign: `brand-${RUN}`,
        ft_lp: '/lp/whatsapp-crm',
        ft_ref: 'www.google.com',
        ft_at: new Date(now - 86_400_000).toISOString(),
        lang: 'en',
    });
    await page.goto(`${PLATFORM.platformUrl}/signup?${q}`);
    const hidden = page.locator('input[name="attribution"]');
    await expect(hidden).toHaveCount(1);
    const sent = JSON.parse((await hidden.getAttribute('value')) ?? '{}');
    expect(sent.first_touch.source).toBe('google');
    expect(sent.last_touch.campaign).toBe(`nov-${RUN}`);

    await page.getByLabel('Full name').fill('Uma Tracking');
    await page.getByLabel('Work e-mail').fill(email);
    await page
        .getByLabel('Password', { exact: true })
        .fill('Quiet-harbour-signal-47'); // gitleaks:allow (test fixture)
    await page.getByLabel('Company name').fill(company);
    await page.getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByRole('heading', { name: 'Check your e-mail' }),
    ).toBeVisible();
    const text = await waitForMail(email, /Confirm your e-mail/);
    const link =
        /https?:\/\/\S+\/verify-email\?token=msv_[A-Za-z0-9_-]+\S*/.exec(
            text,
        )?.[0];
    expect(link).toBeTruthy();
    await page.goto(link!);
    await expect(page.getByText('Your e-mail is verified')).toBeVisible();

    await adminSignIn(page);
    await page.goto(PLATFORM.adminUrl + '/acquisition');
    await expect(
        page.getByRole('heading', { name: 'Acquisition' }),
    ).toBeVisible();
    await page.getByRole('searchbox').fill(company);
    const row = page.getByTestId('acq-row').filter({ hasText: company });
    await expect(row).toHaveCount(1);
    await expect(row.getByTestId('acq-source')).toHaveText('google');
    await expect(row.getByTestId('acq-campaign')).toHaveText(`brand-${RUN}`);
    await expect(row.getByText('Confirmed')).toBeVisible();
    await expect(row.getByTestId('acq-paying')).toHaveText('No');
    await expect(page.getByTestId('acq-by-campaign')).toContainText(
        `brand-${RUN}`,
    );

    // CSV export of the same range.
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTestId('acquisition-export').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(
        /^messora-acquisition-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/,
    );
    const path = await download.path();
    const { readFileSync } = await import('node:fs');
    const csv = readFileSync(path!, 'utf8');
    expect(csv.split('\n')[0]).toContain('ft_source');
    expect(csv).toContain(`brand-${RUN}`);
    expect(csv).toContain(`nov-${RUN}`);
});
