import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

/**
 * The company media library. A marketer uploads a campaign
 * image in the campaign form with "Save to library" and "Share with the
 * team" on; another member (the agent) finds it in /library. A file kept
 * private stays hidden from the agent. The template builder picks an
 * example from the library. Needs identity.spec.ts (ari@example.com).
 *
 * With E2E_SHOTS=<dir> it saves light and dark screenshots of the library
 * (grid, list, detail drawer) and of the picker.
 */

const PROJECT = process.env.E2E_PROJECT ?? 'messora-e2e';
const SHOTS = process.env.E2E_SHOTS;
const PASSWORD = 'Another-strong-pass-73';
const LALE = { email: 'lale@example.com', password: PASSWORD };
const AGENT = { email: 'ari@example.com', password: PASSWORD };
const PERMISSIONS = [
    'channels.read',
    'templates.read',
    'templates.manage',
    'campaigns.read',
    'campaigns.create',
    'segments.read',
    'contacts.read',
    'library.read',
    'library.upload',
    'library.manage',
];
const TAG = String(Date.now()).slice(-6);
const ACCOUNT = `E2E Library ${TAG}`;
const PHONE_ID = `9402${TAG}`;
const TEMPLATE = `e2e_lib_${TAG}`;
const FOLDER = `Kampanyalar ${TAG}`;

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

/**
 * A small PNG with a colour gradient (decodable: the server previews it).
 * note goes into a text chunk, so each run uploads bytes of its own (the
 * library stores equal content once).
 */
function png(width: number, height: number, hue: number, note = TAG): Buffer {
    const raw = Buffer.alloc((width * 3 + 1) * height);
    for (let y = 0; y < height; y++) {
        const row = y * (width * 3 + 1);
        raw[row] = 0;
        for (let x = 0; x < width; x++) {
            const i = row + 1 + x * 3;
            raw[i] = (hue + (x * 255) / width) % 256;
            raw[i + 1] = (y * 255) / height;
            raw[i + 2] = 255 - (x * 128) / width;
        }
    }
    const chunk = (type: string, data: Buffer) => {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length);
        const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(td));
        return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 2; // RGB
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', ihdr),
        chunk('tEXt', Buffer.from(`Comment\0${note}`, 'latin1')),
        chunk('IDAT', deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

async function signIn(page: Page, who: { email: string; password: string }) {
    await page.goto('/login');
    await page.getByLabel('E-mail').fill(who.email);
    await page.getByLabel('Password', { exact: true }).fill(who.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    // The home's heading greets whoever signed in.
    await expect(page.getByTestId('home-heading')).toBeVisible();
}

function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return () => expect(errors, 'browser errors').toEqual([]);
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

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
    const hash = sql(
        `SELECT password_hash FROM users WHERE email = 'ari@example.com'`,
    );
    expect(hash, 'identity.spec.ts must run first').toMatch(/^\$argon2id\$/);
    sql(`
        WITH r AS (INSERT INTO roles (key, name, rank) VALUES ('e2e_library', 'Library (E2E)', 25)
                   ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id),
             p AS (INSERT INTO role_permissions (role_id, permission_key)
                   SELECT r.id, k FROM r, unnest(ARRAY['${PERMISSIONS.join("','")}']) k ON CONFLICT DO NOTHING),
             u AS (INSERT INTO users (email, name, password_hash, email_verified_at)
                   SELECT '${LALE.email}', 'Lale Pazarlama', password_hash, now() FROM users WHERE email = 'ari@example.com'
                   ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id)
        INSERT INTO tenant_memberships (user_id, role_id) SELECT u.id, r.id FROM u, r ON CONFLICT DO NOTHING;`);
    // A disabled account (nothing reaches Meta) with an image template.
    sql(`
        WITH a AS (INSERT INTO whatsapp_accounts (name, waba_id, access_token_enc, status)
                   VALUES ('${ACCOUNT}', '9401${TAG}', '\\x00', 'disabled') RETURNING id),
             n AS (INSERT INTO phone_numbers (account_id, phone_number_id, display_phone_number, verified_name)
                   SELECT id, '${PHONE_ID}', '+1 555 ${TAG}', 'Kütüphane' FROM a RETURNING account_id)
        INSERT INTO message_templates (account_id, meta_template_id, name, language, category, status, components)
        SELECT account_id, 'e2e-lib-${TAG}', '${TEMPLATE}', 'tr', 'MARKETING', 'APPROVED',
               '[{"type":"HEADER","format":"IMAGE"},{"type":"BODY","text":"Merhaba {{1}}, kış indirimi başladı!"}]'::jsonb
        FROM n;`);
});

test('an image uploaded in the campaign form is saved, shared and reused', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    const name = `E2E library ${TAG}`;
    const file = `kampanya-${TAG}.png`;
    await signIn(page, LALE);
    await page.goto('/campaigns/new');
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('combobox', { name: 'Sender' }).click();
    await page.getByRole('option', { name: new RegExp(`555 ${TAG}`) }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('combobox', { name: 'Template' }).click();
    await page.getByRole('option', { name: new RegExp(TEMPLATE) }).click();
    await page.getByRole('button', { name: 'Next' }).click();

    // "Save to library" and "Share with the team" are chosen before the
    // file (it uploads as soon as it is picked): both start on for an
    // image (the workspace shares by default).
    const media = page.getByTestId('param-media');
    const save = media.getByTestId('param-media-picker-save');
    const share = media.getByTestId('param-media-picker-share');
    await expect(save).toHaveAttribute('data-state', 'checked');
    await expect(share).toHaveAttribute('data-state', 'checked');
    // Turning saving off turns sharing off; on again restores the default.
    await save.click();
    await expect(share).toHaveAttribute('data-state', 'unchecked');
    await expect(share).toBeDisabled();
    await save.click();
    await expect(share).toHaveAttribute('data-state', 'checked');
    await shoot(page, 'picker-upload');
    // Picking the file is enough: no second click.
    await media.locator('input[type="file"]').setInputFiles({
        name: file,
        mimeType: 'image/png',
        buffer: png(640, 360, 40),
    });
    await expect(media.getByTestId('param-media-picker-done')).toContainText(
        file,
    );
    await expect(media).toContainText(`From the library: ${file}`);
    await expect(media.getByTestId('param-media-picker-upload')).toHaveCount(0);

    await page.getByRole('combobox', { name: 'Body {{1}}' }).click();
    await page.getByRole('option', { name: 'Full name' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('radio', { name: 'All contacts' }).check();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(/\/campaigns\/[0-9a-f-]{36}$/);

    // Stored once, shared, and the campaign names it by asset_id.
    const asset = sql(
        `SELECT id || '|' || visibility FROM media_assets WHERE name = '${file}'`,
    );
    const [assetId, visibility] = asset.split('|');
    expect(visibility).toBe('team');
    const params = JSON.parse(
        sql(
            `SELECT template_params::text FROM campaigns WHERE name = '${name}'`,
        ),
    );
    expect(params.header_media).toEqual({
        type: 'image',
        asset_id: assetId,
        filename: file,
    });
    // The campaign is recorded as a use.
    expect(
        sql(
            `SELECT count(*) FROM media_asset_uses WHERE asset_id = '${assetId}' AND ref_kind = 'campaign'`,
        ),
    ).toBe('1');

    // Lale also uploads a private file in the library itself.
    await page.goto('/library');
    await expect(
        page.getByRole('heading', { name: 'Media library', level: 1 }),
    ).toBeVisible();
    await page.getByTestId('library-upload-share').click();
    await page.getByTestId('library-file-input').setInputFiles([
        {
            name: `private-${TAG}.png`,
            mimeType: 'image/png',
            buffer: png(400, 400, 160),
        },
        {
            name: `brosur-${TAG}.pdf`,
            mimeType: 'application/pdf',
            buffer: Buffer.from(
                `%PDF-1.4\n%e2e ${TAG}\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`,
            ),
        },
    ]);
    await expect(
        page
            .getByTestId('library-asset')
            .filter({ hasText: `private-${TAG}.png` }),
    ).toBeVisible();
    await expect(
        page
            .getByTestId('library-asset')
            .filter({ hasText: `brosur-${TAG}.pdf` }),
    ).toBeVisible();
    expect(
        sql(
            `SELECT visibility FROM media_assets WHERE name = 'private-${TAG}.png'`,
        ),
    ).toBe('private');
    noErrors();
});

test('another member sees the shared file in the library, not the private one', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page, AGENT);
    await page.getByRole('link', { name: 'Library' }).click();
    await expect(page).toHaveURL(/\/library$/);
    const shared = page
        .getByTestId('library-asset')
        .filter({ hasText: `kampanya-${TAG}.png` });
    await expect(shared).toBeVisible();
    await expect(
        page
            .getByTestId('library-asset')
            .filter({ hasText: `private-${TAG}.png` }),
    ).toHaveCount(0);
    // The preview was made by the server.
    await expect(shared.locator('img')).toHaveAttribute('src', /thumbnail=1/);
    await shoot(page, 'library-grid');

    // The detail drawer: preview, metadata, where it is used.
    await shared.click();
    const drawer = page.getByTestId('library-detail');
    await expect(
        drawer.getByTestId('library-preview').locator('img'),
    ).toBeVisible();
    // The small copy is shown (the original is a link), kept by the browser
    // and confined; a download is kept by nobody.
    const small = await drawer
        .getByTestId('library-preview')
        .locator('img')
        .getAttribute('src');
    expect(small).toMatch(/^\/bff\/library\/[0-9a-f-]+\?preview=1$/);
    const shown = await page.request.get(small!);
    expect(shown.status()).toBe(200);
    expect(shown.headers()['cache-control']).toBe(
        'private, max-age=86400, immutable',
    );
    expect(shown.headers()['content-security-policy']).toBe(
        "default-src 'none'; sandbox",
    );
    const again = await page.request.get(small!, {
        headers: { 'If-None-Match': shown.headers()['etag']! },
    });
    expect(again.status()).toBe(304);
    const saved = await page.request.get(
        small!.replace('preview=1', 'download=1'),
    );
    expect(saved.headers()['cache-control']).toBe('no-store');
    await expect(drawer).toContainText('640 × 360 px');
    await expect(drawer).toContainText('Lale Pazarlama');
    await expect(drawer.getByTestId('library-uses')).toContainText(
        `E2E library ${TAG}`,
    );
    // The agent did not upload it: read only.
    await expect(drawer.getByLabel('Name')).toBeDisabled();
    await shoot(page, 'library-drawer');
    await page.keyboard.press('Escape');

    await page.getByRole('radio', { name: 'List' }).click();
    await expect(
        page
            .getByTestId('library-row')
            .filter({ hasText: `kampanya-${TAG}.png` }),
    ).toBeVisible();
    await shoot(page, 'library-list');
    noErrors();
});

test('the uploader manages a file and deleting one in use warns first', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page, LALE);
    await page.goto('/library');
    const card = page
        .getByTestId('library-asset')
        .filter({ hasText: `kampanya-${TAG}.png` });
    await card.click();
    const drawer = page.getByTestId('library-detail');
    await drawer.getByLabel('Tags').fill('Kış, indirim');
    // A new folder is created on the way and chosen at once.
    await drawer.getByRole('button', { name: 'New folder' }).click();
    const naming = page.getByTestId('folder-dialog');
    await naming.getByLabel('Folder name').fill(FOLDER);
    await naming.getByRole('button', { name: 'Create' }).click();
    await expect(naming).toHaveCount(0);
    await expect(drawer.getByTestId('asset-folder-select')).toContainText(
        FOLDER,
    );
    await drawer.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('File updated.')).toBeVisible();
    expect(
        sql(
            `SELECT folder || '|' || array_to_string(tags, ',') FROM media_assets WHERE name = 'kampanya-${TAG}.png'`,
        ),
    ).toBe(`${FOLDER}|kış,indirim`);
    await page.keyboard.press('Escape');

    // Search finds names and tags.
    await page.getByTestId('library-search').fill('indirim');
    await expect(card).toBeVisible();
    await expect(
        page
            .getByTestId('library-asset')
            .filter({ hasText: `brosur-${TAG}.pdf` }),
    ).toHaveCount(0);
    await page.getByTestId('library-search').fill('');

    // The file left the top level: it stands in its folder.
    const tile = page.getByTestId('library-folder').filter({ hasText: FOLDER });
    await expect(tile).toContainText('1 file');
    await expect(card).toHaveCount(0);
    await shoot(page, 'library-folders');
    await tile.getByRole('button', { name: FOLDER }).first().click();
    await expect(page).toHaveURL(/folder=Kampanyalar/);
    await expect(card).toBeVisible();

    // The draft campaign still uses it: the delete names it first.
    await card.getByTestId('asset-menu').click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const dialog = page.getByTestId('library-delete');
    await dialog.getByTestId('library-delete-confirm').click();
    await expect(dialog.getByTestId('library-delete-uses')).toContainText(
        `E2E library ${TAG}`,
    );
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect(
        sql(
            `SELECT count(*) FROM media_assets WHERE name = 'kampanya-${TAG}.png'`,
        ),
    ).toBe('1');

    // A file nothing uses goes at once.
    await page
        .getByTestId('library-trail')
        .getByRole('button', { name: 'Files' })
        .click();
    const pdf = page
        .getByTestId('library-asset')
        .filter({ hasText: `brosur-${TAG}.pdf` });
    await pdf.getByTestId('asset-menu').click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByTestId('library-delete-confirm').click();
    await expect(pdf).toHaveCount(0);

    // Several files move together; removing a folder keeps its files.
    await page.getByTestId('library-new-folder').click();
    const dialog2 = page.getByTestId('folder-dialog');
    await dialog2.getByLabel('Folder name').fill(`Arşiv ${TAG}`);
    await dialog2.getByRole('button', { name: 'Create' }).click();
    const archive = page
        .getByTestId('library-folder')
        .filter({ hasText: `Arşiv ${TAG}` });
    await expect(archive).toContainText('0 files');
    const own = page
        .getByTestId('library-asset')
        .filter({ hasText: `private-${TAG}.png` });
    await own.hover();
    await own.getByRole('checkbox').check();
    await page
        .getByTestId('library-bulk')
        .getByRole('button', { name: 'Move' })
        .click();
    const move = page.getByTestId('move-dialog');
    await move.getByTestId('move-to-select').click();
    await page.getByRole('option', { name: `Arşiv ${TAG}` }).click();
    await move.getByRole('button', { name: 'Move', exact: true }).click();
    await expect(archive).toContainText('1 file');
    await expect(own).toHaveCount(0);
    await archive.getByTestId('folder-menu').click();
    await page.getByRole('menuitem', { name: 'Remove folder' }).click();
    await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Remove folder' })
        .click();
    await expect(archive).toHaveCount(0);
    await expect(own).toBeVisible();
    noErrors();
});

test('the template builder picks its example from the library', async ({
    page,
}) => {
    const noErrors = watchErrors(page);
    await signIn(page, LALE);
    await page.goto('/templates/new');
    const builder = page.getByTestId('template-builder');
    await builder
        .getByTestId('section-header')
        .getByRole('radio', { name: 'Image' })
        .click();
    await builder.getByRole('combobox', { name: 'Account' }).click();
    await page.getByRole('option', { name: ACCOUNT }).click();
    const picker = builder.getByTestId('tpl-header-picker');
    await picker.getByRole('radio', { name: 'Library' }).click();
    const item = picker
        .getByTestId('tpl-header-picker-asset')
        .filter({ hasText: `kampanya-${TAG}.png` });
    await expect(item).toBeVisible();
    await shoot(page, 'picker-library');
    // The seeded account has no App ID (and nothing reaches Meta): the
    // library file goes to the API, whose answer is shown on the field.
    const sent = page.waitForRequest(
        (r) => r.method() === 'POST' && r.url().includes('/templates/new'),
    );
    await item.click();
    await sent;
    await expect(picker.getByRole('alert')).toContainText(/App ID|disabled/i);
    noErrors();
});

test('an image picked for a template header uploads at once', async ({
    page,
}) => {
    // The customer's case: an image picked on the Upload tab of the header
    // picker ("image (14).png", 792 KB). Before, the file waited for a
    // second click on "Upload" and submitting said "Upload an example file
    // for the header" (templates.validation.headerSample).
    const noErrors = watchErrors(page);
    await signIn(page, LALE);
    await page.goto('/templates/new');
    const builder = page.getByTestId('template-builder');
    await builder
        .getByTestId('section-header')
        .getByRole('radio', { name: 'Image' })
        .click();
    await builder.getByRole('combobox', { name: 'Account' }).click();
    await page.getByRole('option', { name: ACCOUNT }).click();
    const picker = builder.getByTestId('tpl-header-picker');
    const stored = page.waitForResponse(
        (r) =>
            r.request().method() === 'POST' &&
            r.url().includes('/bff/library-upload'),
    );
    const sample = page.waitForRequest(
        (r) => r.method() === 'POST' && r.url().includes('/templates/new'),
    );
    await picker.locator('input[type="file"]').setInputFiles({
        name: `image (14) ${TAG}.png`,
        mimeType: 'image/png',
        buffer: png(1080, 1080, 200),
    });
    // Stored in the library and sent on as the example, with no click.
    expect((await stored).status()).toBe(201);
    await sample;
    await expect(picker.getByTestId('tpl-header-picker-upload')).toHaveCount(0);
    // The seeded account has no App ID: the picker says so, with "Try
    // again".
    await expect(picker.getByTestId('tpl-header-picker-failed')).toContainText(
        /App ID|disabled/i,
    );
    await expect(picker.getByTestId('tpl-header-picker-retry')).toBeVisible();
    noErrors();
});
