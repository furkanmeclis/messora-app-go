import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { homeHeading } from './regexp';

/**
 * The template builder and time-limited offers. Needs identity.spec.ts to
 * have run first (the user below reuses its password hash).
 *
 * The E2E stack has no Meta mock (see campaigns.spec.ts): the seeded
 * account is disabled, so a template that passes the server's component
 * validation is refused with "This WhatsApp account is disabled." instead
 * of reaching Meta. That refusal is what proves the builder's JSON passed
 * the server's checks; the exact JSON Meta receives is covered by the
 * integration tests (apps/backend/internal/app/offers_integration_test.go).
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const USER = { email: 'tina@example.com', password: 'Another-strong-pass-73' };
const PERMISSIONS = [
    'channels.read',
    'templates.read',
    'templates.manage',
    'campaigns.read',
    'campaigns.create',
];
const TAG = String(Date.now()).slice(-6);
const ACCOUNT = `E2E Templates ${TAG}`;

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

async function signIn(page: Page) {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(USER.email);
    await page.getByLabel('Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByRole('heading', { name: homeHeading('Tina') }),
    ).toBeVisible();
}

function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return () => expect(errors, 'browser errors').toEqual([]);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(
        hash,
        'identity.spec.ts must run first (it creates ari@example.com)',
    ).toMatch(/^\$argon2id\$/);
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_templates', 'Templates (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${USER.email}', 'Tina Templates', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
    // A disabled account with an approved limited-time offer template.
    sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('${ACCOUNT}', '9301${TAG}', '\\x00', 'disabled') RETURNING id)
        INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components, quality_score)
        SELECT id, 'e2e-lto-${TAG}', 'e2e_lto_${TAG}', 'en_US', 'MARKETING', 'APPROVED',
               '[{"type":"LIMITED_TIME_OFFER","limited_time_offer":{"text":"Hurry up!","has_expiration":true}},
                 {"type":"BODY","text":"Hi {{1}}, use {{2}} today.","example":{"body_text":[["Ece","XMAS"]]}},
                 {"type":"BUTTONS","buttons":[{"type":"COPY_CODE","example":"XMAS"},{"type":"URL","text":"Shop","url":"https://shop.test/"}]}]'::jsonb,
               'GREEN'
        FROM a;`);
});

test('the builder makes a limited-time offer template and checks Meta’s limits', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page);
    await page.goto('/templates');
    // The seeded template shows its special type and quality.
    const card = page
        .getByTestId('template')
        .filter({ hasText: `e2e_lto_${TAG}` });
    await expect(card).toContainText('Limited-time offer');
    await expect(card).toContainText('Quality: green');

    await page.getByTestId('new-template').click();
    await expect(page).toHaveURL(/\/templates\/new$/);
    const builder = page.getByTestId('template-builder');
    await builder.getByRole('radio', { name: /Limited-time offer/ }).click();
    // Marketing only: the category is fixed.
    await expect(
        builder.getByRole('combobox', { name: 'Category' }),
    ).toBeDisabled();

    await builder.getByRole('combobox', { name: 'Account' }).click();
    await page.getByRole('option', { name: ACCOUNT }).click();
    await builder
        .getByRole('textbox', { name: 'Name', exact: true })
        .fill(`e2e_offer_${TAG}`);
    await builder.getByLabel('Offer text').fill('Ends tonight, hurry up!');
    const body = builder.getByLabel('Body', { exact: true });
    await body.fill('Hello ');
    await builder.getByRole('button', { name: 'Add variable' }).click();
    await page.getByRole('menuitem', { name: 'Customer name' }).click();
    await expect(body).toHaveValue('Hello {{1}}');
    // It comes with an example of what was chosen.
    await expect(builder.getByLabel('Body {{1}}')).toHaveValue('Anna');
    await body.fill('Hello {{1}}, your code is ready.');
    await builder.getByLabel('Body {{1}}').fill('Ece');
    await builder.getByLabel('Example coupon').fill('XMAS25');
    await builder.getByLabel('Button text').fill('Shop now');
    await builder
        .getByLabel('Address', { exact: true })
        .fill('https://shop.test/xmas');

    // The live preview: offer row with countdown, coupon and buttons.
    const preview = page.getByTestId('template-preview');
    await expect(preview.getByTestId('preview-offer')).toContainText(
        'Offer ends in',
    );
    await expect(preview.getByTestId('preview-offer')).toContainText('XMAS25');
    await expect(preview).toContainText('Hello Ece, your code is ready.');
    await expect(preview).toContainText('Copy code');

    // Meta's 16-character limit on the offer text is checked before sending.
    await page.getByTestId('template-submit').click();
    await expect(page.locator('#tpl-lto-text-error')).toBeVisible();
    await builder.getByLabel('Offer text').fill('Hurry up!');

    // Valid: the server's component checks pass and only the disabled
    // account stops it from reaching Meta.
    await page.getByTestId('template-submit').click();
    await expect(
        page.getByRole('alert').filter({ hasText: 'disabled' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/templates\/new$/);
    noErrors();
});

test('typing goes on behind an added variable', async ({ page }) => {
    await signIn(page);
    await page.goto('/templates/new');
    const builder = page.getByTestId('template-builder');
    const body = builder.getByLabel('Body', { exact: true });
    await body.fill('Hello , welcome');
    // Between "Hello " and the comma, all with the keyboard and without a
    // pause: the menu is still closing while the next keys arrive.
    await body.press('Home');
    for (let i = 0; i < 6; i++) await body.press('ArrowRight');
    await builder.getByRole('button', { name: 'Add variable' }).focus();
    await page.keyboard.press('Enter');
    await expect(
        page.getByRole('menuitem', { name: 'Customer name' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.type(' (dear customer)');
    await expect(body).toHaveValue('Hello {{1}} (dear customer), welcome');
    // Once the menu is gone the caret is still where the typing ended.
    await expect(page.getByRole('menu')).toHaveCount(0);
    await page.keyboard.type('!');
    await expect(body).toHaveValue('Hello {{1}} (dear customer)!, welcome');
});

test('the carousel builder keeps cards identical and previews them side by side', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page);
    await page.goto('/templates/new');
    const builder = page.getByTestId('template-builder');
    await builder.getByRole('radio', { name: /Carousel/ }).click();
    const cards = page.getByTestId('preview-cards').locator(':scope > li');
    await expect(cards).toHaveCount(2);
    await builder.getByTestId('add-card').click();
    await expect(cards).toHaveCount(3);
    await builder.getByLabel('Body', { exact: true }).fill('Our picks for you');
    // Every card needs its sample image before Meta's review.
    await builder.getByRole('combobox', { name: 'Account' }).click();
    await page.getByRole('option', { name: ACCOUNT }).click();
    await builder
        .getByRole('textbox', { name: 'Name', exact: true })
        .fill(`e2e_cards_${TAG}`);
    await page.getByTestId('template-submit').click();
    await expect(page.locator('#tpl-card-0-media-error')).toBeVisible();
    noErrors();
});

test('the offer screen: a new offer and its template in one form', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page);
    await page.goto('/templates/offers');
    await page.getByTestId('new-offer').click();
    await expect(page).toHaveURL(/\/templates\/offers\/new$/);
    const guide = page.getByTestId('offer-guide');
    const preview = page.getByTestId('offer-guide-preview');

    // Sensible defaults: a week ahead, a ready message and button text.
    await expect(preview.getByTestId('preview-offer')).toContainText(
        /Offer ends in [67] d/,
    );
    await expect(preview).toContainText('Visit website');

    // Every field shows in the live preview as you type.
    await guide.getByLabel('Offer title').fill('Big winter sale today');
    await guide.getByLabel('Coupon code (optional)').fill('snow15');
    await expect(guide.getByLabel('Coupon code (optional)')).toHaveValue(
        'SNOW15',
    );
    await guide.getByLabel('Website link').fill('https://shop.test/snow');
    await guide.getByLabel('Message text').fill('Hi {{1}}, coats are 15% off.');
    await guide.getByLabel('Example for {{1}}').fill('Ece');
    await expect(preview).toContainText('Hi Ece, coats are 15% off.');
    await expect(preview.getByTestId('preview-offer')).toContainText('SNOW15');
    await expect(preview).toContainText('Copy code');

    // The 16-character limit of the offer title is checked first.
    await page.getByTestId('offer-guide-submit').click();
    await expect(page.locator('#offer-title-error')).toBeVisible();
    await guide.getByLabel('Offer title').fill('Snow sale');
    await expect(preview.getByTestId('preview-offer')).toContainText(
        'Snow sale',
    );

    // The account lives under Advanced when there are several.
    await guide.getByText('Advanced options').click();
    await expect(guide.getByLabel('Template name')).toBeVisible();
    const account = guide.getByRole('combobox', { name: 'WhatsApp account' });
    if (await account.isVisible()) {
        await account.click();
        await page.getByRole('option', { name: ACCOUNT }).click();
    }
    await expect(guide.getByLabel('Template name')).toHaveAttribute(
        'placeholder',
        /offer_snow_sale_\d{4}_\d{4}/,
    );

    // Submitting asks once (Meta's review time), then the server builds
    // the template: its checks pass and only the disabled account stops
    // it from reaching Meta. Nothing is stored.
    await page.getByTestId('offer-guide-submit').click();
    await expect(page.getByRole('alertdialog')).toContainText('48 hours');
    await page.getByTestId('offer-guide-confirm').click();
    await expect(
        page.getByRole('alert').filter({ hasText: 'disabled' }),
    ).toBeVisible();
    expect(sql(`SELECT count(*) FROM offers WHERE title = 'Snow sale'`)).toBe(
        '0',
    );
    noErrors();
});

test('offers: reuse an approved template, start a campaign, then end it', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page);
    await page.goto('/templates');
    await page.getByRole('link', { name: 'Offers' }).click();
    await expect(
        page.getByRole('heading', { name: 'Offers', level: 1 }),
    ).toBeVisible();

    await page.getByTestId('new-offer').click();
    const guide = page.getByTestId('offer-guide');
    await guide.getByLabel('Offer title').fill(`Winter sale ${TAG}`);
    await guide.getByLabel('Coupon code (optional)').fill('WINTER25');
    // An approved limited-time offer template is picked for you.
    await guide
        .getByRole('radio', { name: /Use an approved template/ })
        .click();
    await expect(
        guide.getByRole('combobox', { name: 'Approved template' }),
    ).toContainText(`e2e_lto_${TAG}`);
    const preview = page.getByTestId('offer-guide-preview');
    await expect(preview.getByTestId('preview-offer')).toContainText(
        /Offer ends in \d+ d/,
    );
    await expect(preview.getByTestId('preview-offer')).toContainText(
        'WINTER25',
    );
    // No review needed: created at once, with its approval shown.
    await page.getByTestId('offer-guide-submit').click();
    const done = page.getByTestId('offer-created');
    await expect(done).toContainText('Offer created');
    // It starts now by default: active at once.
    await expect(done).toContainText('Active');
    await expect(done).toContainText('Approved');
    expect(
        sql(
            `SELECT status || ' ' || coupon_code FROM offers WHERE title = 'Winter sale ${TAG}'`,
        ),
    ).toBe('active WINTER25');

    // The next step: a campaign with this offer, prefilled.
    await done.getByTestId('offer-start-campaign').click();
    await expect(page).toHaveURL(/\/campaigns\/new\?offer=/);
    await expect(page.locator('#cw-name')).toHaveValue(`Winter sale ${TAG}`);

    await page.goto('/templates/offers');
    const row = page
        .getByTestId('offer')
        .filter({ hasText: `Winter sale ${TAG}` });
    await expect(row).toContainText('Active');
    await expect(row).toContainText('WINTER25');
    await expect(row).toContainText('Approved');
    await expect(
        row.getByRole('link', {
            name: `Start a campaign with Winter sale ${TAG}`,
        }),
    ).toBeVisible();

    await row
        .getByRole('button', { name: `End Winter sale ${TAG} now` })
        .click();
    await expect(row).toContainText('Ended');
    expect(
        sql(`SELECT status FROM offers WHERE title = 'Winter sale ${TAG}'`),
    ).toBe('expired');
    noErrors();
});
