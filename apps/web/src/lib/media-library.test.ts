import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    choiceFor,
    initialChoice,
    pickerChoice,
    pickProblem,
    uploadPercent,
    kindOfMime,
    folderNameProblem,
    folderTrail,
    folderTree,
    inFolder,
    libraryPlace,
    parentFolder,
    placeQuery,
    parseTags,
    setSave,
    setShare,
    uploadQuery,
    usesFromDetails,
    visibilityOf,
    resizedForWhatsapp,
    whatsappProblem,
    type AssetLike,
} from './media-library.ts';

const MB = 1024 * 1024;
const img = (o: Partial<AssetLike> = {}): AssetLike => ({
    name: 'a.jpg',
    kind: 'image',
    mime_type: 'image/jpeg',
    size_bytes: MB,
    width: 1200,
    height: 628,
    ...o,
});

test('images: JPEG/PNG up to 5 MB and 4096 px', () => {
    assert.equal(whatsappProblem(img(), 'image'), null);
    assert.equal(
        whatsappProblem(img({ mime_type: 'image/png' }), 'image'),
        null,
    );
    assert.deepEqual(
        whatsappProblem(img({ mime_type: 'image/gif' }), 'image'),
        {
            code: 'type',
            want: 'image',
        },
    );
    assert.equal(whatsappProblem(img({ size_bytes: 5 * MB }), 'image'), null);
    // Beyond the limits and not measured: refused as before.
    const unmeasured = { width: null, height: null };
    assert.deepEqual(
        whatsappProblem(
            img({ ...unmeasured, mime_type: 'image/webp' }),
            'image',
        ),
        { code: 'type', want: 'image' },
    );
    assert.deepEqual(
        whatsappProblem(img({ ...unmeasured, size_bytes: 6 * MB }), 'image'),
        { code: 'size', want: 'image', maxMb: 5, sizeMb: 6 },
    );
    assert.deepEqual(
        whatsappProblem(img({ width: 9000, height: 5000 }), 'image'),
        { code: 'edge', max: 4096 },
    );
});

test('images beyond the limits that the server converts', () => {
    for (const a of [
        img({ width: 5120, height: 2880 }),
        img({ size_bytes: 9 * MB }),
        img({ mime_type: 'image/webp' }),
        img({ mime_type: 'image/png', width: 4097, height: 10 }),
    ]) {
        assert.equal(whatsappProblem(a, 'image'), null, a.mime_type);
        assert.equal(resizedForWhatsapp(a, 'image'), true, a.mime_type);
    }
    // Within the limits: sent as it is.
    assert.equal(resizedForWhatsapp(img(), 'image'), false);
    // GIFs are not converted.
    assert.equal(
        resizedForWhatsapp(
            img({ mime_type: 'image/gif', size_bytes: 9 * MB }),
            'image',
        ),
        false,
    );
    // Only images used as images.
    assert.equal(
        resizedForWhatsapp(img({ size_bytes: 9 * MB }), 'document'),
        false,
    );
});

test('videos, audio and documents', () => {
    const v = img({
        kind: 'video',
        mime_type: 'video/mp4',
        size_bytes: 15 * MB,
    });
    assert.equal(whatsappProblem(v, 'video'), null);
    assert.equal(
        whatsappProblem({ ...v, size_bytes: 17 * MB }, 'video')?.code,
        'size',
    );
    assert.equal(
        whatsappProblem({ ...v, mime_type: 'video/quicktime' }, 'video')?.code,
        'type',
    );
    const a = img({ kind: 'audio', mime_type: 'audio/ogg', size_bytes: MB });
    assert.equal(whatsappProblem(a, 'audio'), null);
    const d = img({
        kind: 'document',
        mime_type: 'application/pdf',
        size_bytes: 90 * MB,
    });
    assert.equal(whatsappProblem(d, 'document'), null);
    assert.equal(
        whatsappProblem({ ...d, size_bytes: 101 * MB }, 'document')?.code,
        'size',
    );
    assert.equal(
        whatsappProblem({ ...d, mime_type: 'text/csv' }, 'document')?.code,
        'type',
    );
    // A video where an image is wanted.
    assert.deepEqual(whatsappProblem(v, 'image'), {
        code: 'kind',
        want: 'image',
        have: 'video',
    });
});

test('kinds of content types', () => {
    assert.equal(kindOfMime('image/png'), 'image');
    assert.equal(kindOfMime('IMAGE/JPEG; q=1'), 'image');
    assert.equal(kindOfMime('image/svg+xml'), '');
    assert.equal(kindOfMime('video/mp4'), 'video');
    assert.equal(kindOfMime('audio/mpeg'), 'audio');
    assert.equal(kindOfMime('application/pdf'), 'document');
    assert.equal(
        kindOfMime(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ),
        'document',
    );
    assert.equal(kindOfMime('application/zip'), '');
    assert.equal(kindOfMime('text/html'), '');
});

test('picker choice: images and videos are saved, sharing follows the setting', () => {
    assert.deepEqual(initialChoice('image/jpeg', true), {
        save: true,
        share: true,
    });
    assert.deepEqual(initialChoice('video/mp4', false), {
        save: true,
        share: false,
    });
    assert.deepEqual(initialChoice('application/pdf', true), {
        save: false,
        share: false,
    });
    assert.deepEqual(initialChoice('audio/ogg', true), {
        save: false,
        share: false,
    });
    // Without library access nothing is saved.
    assert.deepEqual(initialChoice('image/png', true, false), {
        save: false,
        share: false,
    });
});

test('picker choice: share needs save', () => {
    let c = initialChoice('image/png', true);
    c = setShare(c, false);
    assert.deepEqual(c, { save: true, share: false });
    assert.equal(visibilityOf(c), 'private');
    c = setSave(c, false, true);
    assert.deepEqual(c, { save: false, share: false });
    assert.deepEqual(setShare(c, true), { save: false, share: false });
    c = setSave(c, true, true);
    assert.deepEqual(c, { save: true, share: true });
    assert.equal(visibilityOf(c), 'team');
});

test('upload query', () => {
    const q = uploadQuery(
        ' kampanya.jpg ',
        { save: true, share: true },
        {
            folder: ' Kampanyalar ',
            tags: ['kış', ' ', 'indirim'],
            width: 640,
            height: 480,
            durationMs: 1234.4,
        },
    );
    assert.equal(q.get('filename'), 'kampanya.jpg');
    assert.equal(q.get('visibility'), 'team');
    assert.equal(q.get('folder'), 'Kampanyalar');
    assert.equal(q.get('tags'), 'kış,indirim');
    assert.equal(q.get('width'), '640');
    assert.equal(q.get('duration_ms'), '1234');
    const p = uploadQuery('', { save: true, share: false });
    assert.equal(p.get('filename'), 'file');
    assert.equal(p.get('visibility'), 'private');
    assert.equal(p.has('folder'), false);
});

test('tags and in-use details', () => {
    assert.deepEqual(parseTags('Kış, indirim,,kış '), ['kış', 'indirim']);
    assert.deepEqual(
        usesFromDetails([
            { field: 'campaign', code: 'c1', message: 'Winter' },
            { field: '', code: 'x' },
        ]),
        [{ kind: 'campaign', id: 'c1', label: 'Winter' }],
    );
});

test('folders form a tree with their parents and counts', () => {
    const f = (path: string, files = 0, can_edit = true) => ({
        path,
        files,
        can_edit,
    });
    const tree = folderTree(
        [f('Zam', 1), f('Çay/Yeşil', 2, false), f('Ceviz'), f('Çay/Siyah', 3)],
        'tr-TR',
        false,
    );
    assert.deepEqual(
        tree.map((x) => [x.path, x.files, x.can_edit]),
        [
            ['Ceviz', 0, true],
            // Only its subfolders name it.
            ['Çay', 5, false],
            ['Çay/Siyah', 3, true],
            ['Çay/Yeşil', 2, false],
            ['Zam', 1, true],
        ],
    );
    assert.deepEqual(folderTrail('a/b/c'), ['a', 'a/b', 'a/b/c']);
    assert.deepEqual(folderTrail(''), []);
    assert.equal(parentFolder('a/b'), 'a');
    assert.equal(parentFolder('a'), '');
    assert.equal(inFolder('Yaz 2', 'Yaz'), false);
    assert.equal(inFolder('Yaz/2', 'Yaz'), true);
    // A new name is checked against its neighbours only.
    assert.equal(folderNameProblem('siyah', 'Çay', tree), 'exists');
    assert.equal(folderNameProblem('siyah', '', tree), null);
    assert.equal(folderNameProblem('Siyah', 'Çay', tree, 'Çay/Siyah'), null);
    assert.equal(folderNameProblem('a/b', '', tree), 'slash');
    assert.equal(folderNameProblem('x'.repeat(119), 'Çay', tree), 'long');
});

test('the address names a folder or a view of the library', () => {
    assert.deepEqual(libraryPlace(null, 'Yaz'), {
        view: 'files',
        folder: 'Yaz',
    });
    assert.deepEqual(libraryPlace('mine', 'Yaz'), {
        view: 'mine',
        folder: '',
    });
    assert.deepEqual(libraryPlace('x', undefined), {
        view: 'files',
        folder: '',
    });
    assert.deepEqual(placeQuery({ view: 'files', folder: '' }, 'u1'), {
        folder: '',
    });
    assert.deepEqual(placeQuery({ view: 'mine', folder: '' }, 'u1'), {
        owner_id: 'u1',
    });
});

// The customer's file: picked in the template header, an image of 792 KB.
const customer = { name: 'image (14).png', type: 'image/png', size: 792_000 };

test('a picked file is checked before it uploads', () => {
    assert.equal(pickProblem(customer, 'image', true), null);
    assert.equal(pickProblem(customer, 'image', false), null);
    // A 9 MB phone photo or a WebP goes: the server prepares it.
    const photo = { name: 'p.jpg', type: 'image/jpeg', size: 9 * MB };
    assert.equal(pickProblem(photo, 'image', false), null);
    const webp = { name: 'w.webp', type: 'image/webp', size: MB };
    assert.equal(pickProblem(webp, 'image', true), null);
    assert.deepEqual(pickProblem(webp, 'image', false), {
        code: 'type',
        want: 'image',
    });
    // Beyond the upload limits.
    assert.deepEqual(pickProblem({ ...photo, size: 60 * MB }, 'image', false), {
        code: 'size',
        want: 'image',
        maxMb: 50,
        sizeMb: 60,
    });
    assert.deepEqual(pickProblem({ ...photo, size: 120 * MB }, 'image', true), {
        code: 'size',
        want: 'image',
        maxMb: 100,
        sizeMb: 120,
    });
    // GIFs have their own message; a PDF is not a header image.
    assert.deepEqual(
        pickProblem(
            { name: 'a.gif', type: 'image/gif', size: 10 },
            'image',
            true,
        ),
        { code: 'gif' },
    );
    assert.deepEqual(
        pickProblem(
            { name: 'a.pdf', type: 'application/pdf', size: 10 },
            'image',
            true,
        ),
        { code: 'kind', want: 'image', have: 'document' },
    );
    // Other kinds keep WhatsApp's limits.
    assert.deepEqual(
        pickProblem(
            { name: 'v.mp4', type: 'video/mp4', size: 17 * MB },
            'video',
            false,
        ),
        { code: 'size', want: 'video', maxMb: 16, sizeMb: 17 },
    );
});

test('the upload choice is made before the file is picked', () => {
    // An image header: saved and shared by default, before any file.
    assert.deepEqual(pickerChoice(['image'], true, true, false), {
        save: true,
        share: true,
    });
    assert.deepEqual(pickerChoice(['document'], true, true, false), {
        save: false,
        share: false,
    });
    // Without a caller upload a file can only go to the library.
    assert.deepEqual(pickerChoice(['document'], false, true, true), {
        save: true,
        share: false,
    });
    assert.deepEqual(pickerChoice(['image'], true, false, false), {
        save: false,
        share: false,
    });
    // The user's own choice wins; untouched, the file's type decides.
    const mine = { save: false, share: false };
    assert.equal(choiceFor('image/png', mine, true, true, false), mine);
    assert.deepEqual(choiceFor('application/pdf', null, true, true, false), {
        save: false,
        share: false,
    });
    assert.deepEqual(choiceFor('image/png', null, false, true, false), {
        save: true,
        share: false,
    });
});

test('upload progress is a whole percent below 100 until done', () => {
    assert.equal(uploadPercent(0), 0);
    assert.equal(uploadPercent(Number.NaN), 0);
    assert.equal(uploadPercent(0.456), 45);
    assert.equal(uploadPercent(1), 99);
});
