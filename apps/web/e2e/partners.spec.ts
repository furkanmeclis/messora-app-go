import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { PLATFORM, signInAdmin } from './platform';

/**
 * The provider programme (Partner API). The website's application form
 * posts to the public endpoint (the same JSON the website server sends);
 * the platform admin finds the application in Providers, approves it with
 * a plan that includes the partner feature (a new workspace, its owner
 * invited) and rejects a second one with a reason. Needs identity.spec.ts
 * first (the admin's second factor).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const PLAN = 'provider-e2e';
const RUN = Date.now();
const APPROVED = {
    company: `EasyTrade E2E ${RUN}`,
    email: `provider-${RUN}@example.com`,
};
const REJECTED = {
    company: `Spam Ltd ${RUN}`,
    email: `spam-${RUN}@example.com`,
};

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
            'psql -v ON_ERROR_STOP=1 -qtA -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
        ],
        { cwd: '../..', input: query, encoding: 'utf8' },
    ).trim();
}

/** The JSON the website's provider form sends (apps/website server). */
function application(company: string, email: string) {
    return {
        company,
        contact_name: 'Ayşe Demir',
        email,
        phone: '+905321234567',
        website: 'https://easytrade.example.com',
        expected_monthly_messages: '50k_250k',
        use_case:
            'Muhasebe müşterilerimize e-fatura ve beyanname hatırlatmalarını WhatsApp ile göndermek istiyoruz.',
        locale: 'en',
        consents: [
            {
                key: 'kvkk',
                text: 'I have read the Privacy Notice and agree that my details are processed to answer this request.',
            },
        ],
        source_page: '/en/provider-programme',
    };
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    // An active plan (not listed to workspaces) with the Partner API.
    sql(`
        INSERT INTO plans (key, name_tr, name_en, sort_order, limits, features, active, public)
        VALUES ('${PLAN}', 'Sağlayıcı E2E', 'Provider E2E', 90, '{}',
                '{"partner": true, "public_api": true, "webhooks": true}', true, false)
        ON CONFLICT (key) DO UPDATE SET active = true,
            features = plans.features || '{"partner": true, "public_api": true}'::jsonb;
        -- The plan matrix decides the features that became Market
        -- extensions: the provider plan includes the public API and
        -- webhooks.
        INSERT INTO extension_plan_rules (plan_key, extension_key, state)
        VALUES ('${PLAN}', 'public-api', 'included'), ('${PLAN}', 'webhooks', 'included')
        ON CONFLICT (plan_key, extension_key) DO UPDATE SET state = 'included';`);
});

test('the website form sends two applications', async ({ request }) => {
    for (const a of [APPROVED, REJECTED]) {
        const r = await request.post(
            `${PLATFORM.platformUrl}/api/v1/partner-applications`,
            { data: application(a.company, a.email) },
        );
        expect(r.status()).toBe(202);
        const body = (await r.json()) as { data: { reference: string } };
        expect(body.data.reference).toMatch(/^PA-[A-Z0-9]{8}$/);
    }
    expect(
        sql(
            `SELECT status FROM partner_applications WHERE email = '${APPROVED.email}'`,
        ),
    ).toBe('pending');
});

test('the platform admin approves one with a provider plan', async ({
    page,
}) => {
    await signInAdmin(page);
    // The page opens on the providers and announces the waiting ones.
    await page.goto(PLATFORM.adminUrl + '/providers');
    await expect(
        page.getByRole('heading', { name: 'Providers' }).first(),
    ).toBeVisible();
    await page
        .getByTestId('providers-pending')
        .getByRole('link', { name: 'Review applications' })
        .click();
    await expect(page).toHaveURL(/\/providers\/applications/);
    await page
        .getByTestId('partner-application-row')
        .filter({ hasText: APPROVED.company })
        .click();
    const sheet = page.getByTestId('detail-sheet');
    await expect(sheet.getByText(APPROVED.email)).toBeVisible();
    await expect(sheet.getByText('50,000–250,000')).toBeVisible();
    await expect(sheet.locator('[data-event="received"]')).toBeVisible();

    await sheet.getByTestId('partner-application-approve').click();
    const dialog = page.getByRole('dialog', {
        name: 'Approve this application?',
    });
    await dialog.getByTestId('partner-approve-plan').click();
    await page.getByRole('option', { name: 'Provider E2E' }).click();
    await dialog.getByTestId('partner-approve-confirm').click();
    // The dialog turns from the question into the result.
    const done = page.getByRole('dialog', {
        name: 'The application was approved.',
    });
    await expect(done.getByTestId('partner-owner-accept-url')).toHaveValue(
        /^https?:\/\/.+/,
    );
    await done.getByRole('button', { name: 'Done' }).click();

    await expect(
        sheet.getByTestId('partner-application-status').first(),
    ).toHaveAttribute('data-status', 'approved');
    await expect(sheet.getByTestId('partner-application-workspace')).toHaveText(
        APPROVED.company,
    );
    for (const ev of ['approved', 'workspace_created', 'plan_assigned'])
        await expect(sheet.locator(`[data-event="${ev}"]`)).toBeVisible();

    // The provider's workspace has the plan.
    expect(
        sql(`SELECT t.plan_key FROM partner_applications a JOIN tenants t ON t.id = a.tenant_id
             WHERE a.email = '${APPROVED.email}'`),
    ).toBe(PLAN);
    // Providers work through API keys: the approval installed the public
    // API extension the plan includes.
    expect(
        sql(`SELECT count(*) FROM partner_applications a
             JOIN extension_installations i ON i.tenant_id = a.tenant_id AND i.extension_key = 'public-api'
             WHERE a.email = '${APPROVED.email}'`),
    ).toBe('1');
});

test('the approved provider is on the providers page', async ({ page }) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/providers');
    await expect(
        page.getByTestId('provider-row').filter({ hasText: APPROVED.company }),
    ).toBeVisible();
});

test('the platform admin rejects the other with a reason', async ({ page }) => {
    await signInAdmin(page);
    await page.goto(PLATFORM.adminUrl + '/providers/applications');
    await page
        .getByTestId('partner-application-row')
        .filter({ hasText: REJECTED.company })
        .click();
    const sheet = page.getByTestId('detail-sheet');
    await sheet.getByTestId('partner-application-reject').click();
    const dialog = page.getByRole('dialog', {
        name: 'Reject this application?',
    });
    // A reason is required.
    await expect(
        dialog.getByTestId('partner-application-reject-confirm'),
    ).toBeDisabled();
    await dialog.getByLabel('Reason').fill('Not a software company.');
    await dialog.getByTestId('partner-application-reject-confirm').click();
    await expect(page.getByText('The application was rejected.')).toBeVisible();
    await expect(
        sheet.getByTestId('partner-application-status').first(),
    ).toHaveAttribute('data-status', 'rejected');
    expect(
        sql(
            `SELECT status || ':' || decision_reason FROM partner_applications WHERE email = '${REJECTED.email}'`,
        ),
    ).toBe('rejected:Not a software company.');
});
