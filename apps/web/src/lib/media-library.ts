import { fold } from '../i18n/text.ts';

/**
 * Media library helpers (docs/LIBRARY.md): WhatsApp's media
 * limits checked when a file is chosen, and the upload choice of the
 * shared picker ("save to library", "share with the team"). Pure
 * functions: unit-tested.
 */

export type AssetKind = 'image' | 'video' | 'document' | 'audio';
export type Visibility = 'private' | 'team';

/** The fields of a library file the checks read. */
export type AssetLike = {
    name: string;
    kind: AssetKind;
    mime_type: string;
    size_bytes: number;
    width?: number | null;
    height?: number | null;
};

const MB = 1024 * 1024;

/** WhatsApp's limits per use (Meta's Cloud API "Supported media types"). */
export const WHATSAPP_LIMITS: Record<
    AssetKind,
    { mimes: string[]; maxBytes: number }
> = {
    image: { mimes: ['image/jpeg', 'image/png'], maxBytes: 5 * MB },
    video: { mimes: ['video/mp4', 'video/3gpp'], maxBytes: 16 * MB },
    audio: {
        mimes: [
            'audio/aac',
            'audio/amr',
            'audio/mpeg',
            'audio/mp4',
            'audio/ogg',
        ],
        maxBytes: 16 * MB,
    },
    document: {
        mimes: [
            'application/pdf',
            'text/plain',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        maxBytes: 100 * MB,
    },
};

/** Meta refuses images longer than this on an edge. */
export const MAX_IMAGE_EDGE = 4096;

/**
 * Library images of these types beyond WhatsApp's image limits are sent
 * as a JPEG copy the server prepares (scaled to fit, at most 5 MB); GIFs
 * are not converted.
 */
export const CONVERTIBLE_IMAGES = ['image/jpeg', 'image/png', 'image/webp'];

/** The largest image (in pixels) the server converts. */
export const MAX_CONVERT_PIXELS = 40_000_000;

/**
 * Whether a library image breaks WhatsApp's image limits but goes out as a
 * prepared JPEG copy: a JPEG, PNG or WebP whose size was measured and is
 * at most MAX_CONVERT_PIXELS.
 */
export function resizedForWhatsapp(a: AssetLike, use: AssetKind): boolean {
    if (use !== 'image' || a.kind !== 'image') return false;
    const mime = a.mime_type.toLowerCase();
    const l = WHATSAPP_LIMITS.image;
    const breaks =
        !l.mimes.includes(mime) ||
        a.size_bytes > l.maxBytes ||
        (a.width ?? 0) > MAX_IMAGE_EDGE ||
        (a.height ?? 0) > MAX_IMAGE_EDGE;
    const w = a.width ?? 0;
    const h = a.height ?? 0;
    return (
        breaks &&
        CONVERTIBLE_IMAGES.includes(mime) &&
        w > 0 &&
        h > 0 &&
        w * h <= MAX_CONVERT_PIXELS
    );
}

/** Why a file cannot be used, as a message key of `library.limits`. */
export type LimitProblem =
    | { code: 'kind'; want: AssetKind; have: AssetKind }
    | { code: 'gif' }
    | { code: 'type'; want: AssetKind }
    | { code: 'size'; want: AssetKind; maxMb: number; sizeMb: number }
    | { code: 'edge'; max: number };

/**
 * Whether a library file can be sent as `use` on WhatsApp; null when it
 * can (images beyond the limits that the server converts included, see
 * resizedForWhatsapp), otherwise what is wrong.
 */
export function whatsappProblem(
    a: AssetLike,
    use: AssetKind,
): LimitProblem | null {
    if (a.kind !== use) return { code: 'kind', want: use, have: a.kind };
    if (resizedForWhatsapp(a, use)) return null;
    const l = WHATSAPP_LIMITS[use];
    if (!l.mimes.includes(a.mime_type.toLowerCase())) {
        return { code: 'type', want: use };
    }
    if (a.size_bytes > l.maxBytes) {
        return {
            code: 'size',
            want: use,
            maxMb: l.maxBytes / MB,
            sizeMb: Math.round((a.size_bytes / MB) * 10) / 10,
        };
    }
    if (
        use === 'image' &&
        ((a.width ?? 0) > MAX_IMAGE_EDGE || (a.height ?? 0) > MAX_IMAGE_EDGE)
    ) {
        return { code: 'edge', max: MAX_IMAGE_EDGE };
    }
    return null;
}

/** The kind of a content type ('' when the library does not keep it). */
export function kindOfMime(mime: string): AssetKind | '' {
    const m = (mime.toLowerCase().split(';')[0] ?? '').trim();
    if (m === 'image/svg+xml') return '';
    if (m.startsWith('image/')) return 'image';
    if (m.startsWith('video/')) return 'video';
    if (m.startsWith('audio/')) return 'audio';
    if (
        m === 'application/pdf' ||
        m.startsWith('text/plain') ||
        m === 'text/csv' ||
        m.startsWith('application/msword') ||
        m.startsWith('application/vnd.ms-') ||
        m.startsWith('application/vnd.openxmlformats-officedocument')
    ) {
        return 'document';
    }
    return '';
}

/**
 * The largest JPEG or PNG a direct upload (not saved to the library: a
 * template example, an inbox or campaign file) takes; the server prepares
 * the copy WhatsApp accepts, as it does for library images.
 */
export const MAX_DIRECT_IMAGE_BYTES = 50 * MB;

/** The largest library file. */
export const MAX_LIBRARY_BYTES = 100 * MB;

/**
 * Why a newly picked file cannot be uploaded for `use`, checked before
 * anything is sent; null when it can. Images WhatsApp would refuse as
 * they are (over 5 MB or 4096 px, a WebP for the library) are prepared by
 * the server, so only their type and the upload limit are checked here;
 * GIFs are refused with their own message.
 */
export function pickProblem(
    f: { name: string; type: string; size: number },
    use: AssetKind,
    save: boolean,
): LimitProblem | null {
    const mime = (f.type.toLowerCase().split(';')[0] ?? '').trim();
    const k = kindOfMime(mime);
    if (k && k !== use) return { code: 'kind', want: use, have: k };
    if (use === 'image') {
        if (mime === 'image/gif') return { code: 'gif' };
        const convertible = save
            ? CONVERTIBLE_IMAGES
            : WHATSAPP_LIMITS.image.mimes;
        if (!convertible.includes(mime)) return { code: 'type', want: use };
        const max = save ? MAX_LIBRARY_BYTES : MAX_DIRECT_IMAGE_BYTES;
        if (f.size > max) {
            return {
                code: 'size',
                want: use,
                maxMb: max / MB,
                sizeMb: Math.round((f.size / MB) * 10) / 10,
            };
        }
        return null;
    }
    return whatsappProblem(
        {
            name: f.name,
            kind: (k || 'document') as AssetKind,
            mime_type: mime,
            size_bytes: f.size,
        },
        use,
    );
}

/**
 * The upload choice shown before a file is picked: the default for the
 * picker's first kind (images and videos saved, shared by the workspace
 * setting). The picker uploads as soon as a file is picked, so the choice
 * is made first; a picker that cannot upload outside the library always
 * saves.
 */
export function pickerChoice(
    kinds: AssetKind[],
    shareByDefault: boolean,
    canSave: boolean,
    mustSave: boolean,
): UploadChoice {
    const first = kinds[0] ?? 'document';
    const c = initialChoice(`${first}/x`, shareByDefault, canSave);
    return mustSave ? setSave(c, canSave, shareByDefault) : c;
}

/**
 * The choice a picked file is uploaded with: the user's when they changed
 * it, otherwise the default for the file's own type (a PDF in the inbox is
 * not saved unless asked).
 */
export function choiceFor(
    mime: string,
    chosen: UploadChoice | null,
    shareByDefault: boolean,
    canSave: boolean,
    mustSave: boolean,
): UploadChoice {
    if (chosen) return chosen;
    const c = initialChoice(mime, shareByDefault, canSave);
    return mustSave ? setSave(c, canSave, shareByDefault) : c;
}

/** An upload's progress as a whole percent, 99 until it is done. */
export function uploadPercent(fraction: number): number {
    if (!Number.isFinite(fraction) || fraction <= 0) return 0;
    return Math.min(99, Math.floor(fraction * 100));
}

/** What the picker does with a newly uploaded file. */
export type UploadChoice = {
    /** Keep the file in the library (reusable). */
    save: boolean;
    /** Share it with the whole workspace (only when saved). */
    share: boolean;
};

/**
 * The initial choice for a new file: images and videos are saved by
 * default (campaign visuals are reused), other files are not; sharing
 * follows the workspace setting. Without library access nothing is saved.
 */
export function initialChoice(
    mime: string,
    shareByDefault: boolean,
    canSave = true,
): UploadChoice {
    const k = kindOfMime(mime);
    const save = canSave && (k === 'image' || k === 'video');
    return { save, share: save && shareByDefault };
}

/** Turning "save" off also turns "share" off; on restores the default. */
export function setSave(
    c: UploadChoice,
    save: boolean,
    shareByDefault: boolean,
): UploadChoice {
    return save
        ? { save: true, share: shareByDefault }
        : { save, share: false };
}

/** "Share" only applies to a saved file. */
export function setShare(c: UploadChoice, share: boolean): UploadChoice {
    return c.save ? { ...c, share } : c;
}

/** The visibility a saved upload is stored with. */
export function visibilityOf(c: UploadChoice): Visibility {
    return c.share ? 'team' : 'private';
}

/** Query of a library upload (/bff/library-upload). */
export function uploadQuery(
    filename: string,
    c: UploadChoice,
    extra: {
        folder?: string;
        tags?: string[];
        width?: number;
        height?: number;
        durationMs?: number;
    } = {},
): URLSearchParams {
    const q = new URLSearchParams({
        filename: filename.trim().slice(0, 240) || 'file',
        visibility: visibilityOf(c),
    });
    if (extra.folder?.trim()) q.set('folder', extra.folder.trim());
    const tags = (extra.tags ?? []).map((t) => t.trim()).filter(Boolean);
    if (tags.length) q.set('tags', tags.join(','));
    if (extra.width && extra.width > 0) q.set('width', String(extra.width));
    if (extra.height && extra.height > 0) q.set('height', String(extra.height));
    if (extra.durationMs !== undefined && extra.durationMs >= 0) {
        q.set('duration_ms', String(Math.round(extra.durationMs)));
    }
    return q;
}

/** Comma-separated tags as a clean list (lower case, unique). */
export function parseTags(s: string): string[] {
    const out: string[] = [];
    for (const t of s.split(',')) {
        const v = t.trim().toLowerCase();
        if (v && !out.includes(v)) out.push(v);
    }
    return out.slice(0, 20);
}

/** A folder of the library ("/" separates it from its parents). */
export type FolderLike = { path: string; files: number; can_edit: boolean };

export const folderName = (path: string) =>
    path.slice(path.lastIndexOf('/') + 1);

/** The folder above ('' at the top level). */
export const parentFolder = (path: string) =>
    path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';

export const joinFolder = (parent: string, name: string) =>
    parent ? `${parent}/${name}` : name;

/** Whether `path` is `folder` or inside it ('' holds everything). */
export const inFolder = (path: string, folder: string) =>
    folder === '' || path === folder || path.startsWith(`${folder}/`);

/** The folder and its parents, from the top: the breadcrumb. */
export function folderTrail(path: string): string[] {
    const parts = path ? path.split('/') : [];
    return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
}

/**
 * Every folder in tree order (a parent before its subfolders, names in the
 * reader's alphabet), with the parents only a longer path names. `files`
 * counts the subfolders' files too.
 */
export function folderTree(
    folders: FolderLike[],
    locale: string,
    canManage: boolean,
): FolderLike[] {
    const all = new Map<string, FolderLike>();
    for (const f of folders) {
        for (const p of folderTrail(f.path)) {
            const have = all.get(p) ?? {
                path: p,
                files: 0,
                can_edit: canManage,
            };
            all.set(p, {
                path: p,
                files: have.files + f.files,
                can_edit: p === f.path ? f.can_edit : have.can_edit,
            });
        }
    }
    const c = new Intl.Collator(locale, { numeric: true });
    return [...all.values()].sort((a, b) => {
        const x = a.path.split('/');
        const y = b.path.split('/');
        for (let i = 0; i < Math.min(x.length, y.length); i++) {
            if (x[i] !== y[i]) return c.compare(x[i]!, y[i]!) || 1;
        }
        return x.length - y.length;
    });
}

/** Why a new folder name cannot be used; null when it can. */
export function folderNameProblem(
    name: string,
    parent: string,
    folders: FolderLike[],
    current?: string,
): 'slash' | 'long' | 'exists' | null {
    const n = name.trim();
    if (/[/\\]/.test(n)) return 'slash';
    const path = joinFolder(parent, n);
    if ([...path].length > 120) return 'long';
    const taken = folders.some(
        (f) =>
            f.path !== current &&
            parentFolder(f.path) === parent &&
            fold(folderName(f.path)) === fold(n),
    );
    return taken ? 'exists' : null;
}

export const LIBRARY_VIEWS = ['files', 'recent', 'mine', 'team'] as const;
export type LibraryView = (typeof LIBRARY_VIEWS)[number];

/** Where the library page stands: a folder, or a list across folders. */
export type LibraryPlace = { view: LibraryView; folder: string };

export function libraryPlace(
    view: string | null | undefined,
    folder: string | null | undefined,
): LibraryPlace {
    const v = LIBRARY_VIEWS.find((x) => x === view) ?? 'files';
    return {
        view: v,
        folder: v === 'files' ? (folder ?? '').slice(0, 120) : '',
    };
}

/** The API filter of a place. */
export function placeQuery(
    p: LibraryPlace,
    me: string,
): { folder?: string; owner_id?: string; visibility?: 'team' } {
    switch (p.view) {
        case 'files':
            return { folder: p.folder };
        case 'recent':
            return {};
        case 'mine':
            return { owner_id: me };
        case 'team':
            return { visibility: 'team' };
    }
}

/** The ASSET_IN_USE details of a refused delete, as uses. */
export function usesFromDetails(
    details: { field?: string; code?: string; message?: string }[],
): { kind: string; id: string; label: string }[] {
    return details
        .filter((d) => d.field && d.code)
        .map((d) => ({
            kind: d.field!,
            id: d.code!,
            label: d.message ?? '',
        }));
}
