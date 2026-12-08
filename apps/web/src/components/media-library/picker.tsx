'use client';

import { inSentence } from '@/i18n/text';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Images, Search, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FileDrop } from '@/components/ui/file-drop';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { listLibraryAction } from '@/app/(panel)/library/actions';
import {
    initialChoice,
    kindOfMime,
    setSave,
    setShare,
    CONVERTIBLE_IMAGES,
    resizedForWhatsapp,
    whatsappProblem,
    WHATSAPP_LIMITS,
    type AssetKind,
    type UploadChoice,
} from '@/lib/media-library';
import type { MediaAsset } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    AssetThumb,
    librarySummary,
    limitMessage,
    uploadToLibrary,
} from './shared';

export type PickerTab = 'upload' | 'library';

/**
 * Chooses a file for a WhatsApp send (template header, inbox attachment,
 * offer image, template example). Two tabs: "Upload" and "Library". A new
 * file can be saved to the library (default on for images and videos) and
 * shared with the team (default: the workspace setting), so it is stored
 * once and reused; with saving off the caller's own upload runs (`onFile`,
 * e.g. straight to Meta). Library files are checked against WhatsApp's
 * limits for `kinds` when picked.
 */
export function MediaLibraryPicker({
    kinds,
    accept,
    onAsset,
    onFile,
    disabled,
    uploadBlocked,
    hint,
    tab: tabProp,
    testId = 'media-picker',
}: {
    /** The kinds this use accepts (one for a header, several for the inbox). */
    kinds: AssetKind[];
    accept?: string;
    /** A library file was chosen or a new file saved to the library. */
    onAsset: (a: MediaAsset) => void | Promise<void>;
    /**
     * The caller's upload of a file not saved to the library; without it
     * new files always go to the library.
     */
    onFile?: (f: File) => Promise<void> | void;
    disabled?: boolean;
    /** Why the caller cannot upload a file outside the library now. */
    uploadBlocked?: string;
    hint?: React.ReactNode;
    /**
     * Shows this tab without the picker's own tab switch (the caller has
     * its own, e.g. Upload / Library / Link).
     */
    tab?: PickerTab;
    testId?: string;
}) {
    const t = useT();
    const [ownTab, setTab] = useState<PickerTab>('upload');
    const tab = tabProp ?? ownTab;
    const [access, setAccess] = useState<boolean | null>(null);
    const [shareDefault, setShareDefault] = useState(true);
    const [file, setFile] = useState<File | null>(null);
    // The person's own choice for the file; until they make one the
    // defaults follow the library summary, which may still be loading
    // when the file is chosen.
    const [picked, setPicked] = useState<UploadChoice | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        void librarySummary().then((s) => {
            if (!live) return;
            setAccess(s !== null);
            if (s) setShareDefault(s.settings.share_by_default);
        });
        return () => {
            live = false;
        };
    }, []);

    const canSave = access === true;
    const defaultChoice = (f: File | null): UploadChoice => {
        if (!f) return { save: false, share: false };
        const c = initialChoice(f.type, shareDefault, canSave);
        // Without a caller upload the file can only go to the library.
        return onFile ? c : setSave(c, canSave, shareDefault);
    };
    const choice = picked ?? defaultChoice(file);
    const choose = (f: File | null) => {
        setFile(f);
        setPicked(null);
        setError(null);
    };

    const kindFor = (f: File) => {
        const k = kindOfMime(f.type);
        return (k && kinds.includes(k) ? k : kinds[0]) as AssetKind;
    };
    const fileProblem = (f: File): string | null => {
        const k = kindOfMime(f.type);
        const use = kindFor(f);
        // A JPEG, PNG or WebP image saved to the library is measured there
        // and, beyond WhatsApp's limits, sent as a prepared copy: checked
        // once stored.
        if (
            choice.save &&
            use === 'image' &&
            CONVERTIBLE_IMAGES.includes(f.type.toLowerCase())
        )
            return null;
        const p = whatsappProblem(
            {
                name: f.name,
                kind: (k || 'document') as AssetKind,
                mime_type: f.type,
                size_bytes: f.size,
            },
            use,
        );
        return p ? limitMessage(t, p) : null;
    };

    const send = async () => {
        if (!file) return;
        const problem = fileProblem(file);
        if (problem) {
            setError(problem);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            if (choice.save) {
                const r = await uploadToLibrary(file, choice);
                if (!r.ok) {
                    setError(r.message);
                    return;
                }
                if (r.deduplicated) {
                    toast.info(
                        t('library.alreadyThere', { name: r.asset.name }),
                    );
                }
                const p = whatsappProblem(r.asset, kindFor(file));
                if (p) {
                    setError(limitMessage(t, p));
                    return;
                }
                await onAsset(r.asset);
            } else if (onFile) {
                await onFile(file);
            }
            setFile(null);
            setPicked(null);
        } finally {
            setBusy(false);
        }
    };

    const blocked = !choice.save && !!uploadBlocked;
    return (
        <div className="space-y-3" data-testid={testId}>
            {!tabProp && (
                <Segmented
                    value={tab}
                    disabled={disabled}
                    onValueChange={setTab}
                    options={[
                        {
                            value: 'upload',
                            label: t('library.picker.uploadTab'),
                            icon: <Upload />,
                        },
                        {
                            value: 'library',
                            label: t('library.picker.libraryTab'),
                            icon: <Images />,
                        },
                    ]}
                />
            )}
            {tab === 'upload' ? (
                <div className="space-y-2">
                    <FileDrop
                        compact
                        accept={accept}
                        file={file}
                        disabled={disabled || busy}
                        onFile={choose}
                        hint={
                            busy ? (
                                <>
                                    <Spinner /> {t('params.media.uploading')}
                                </>
                            ) : (
                                hint
                            )
                        }
                    />
                    {file && (
                        <div
                            className="space-y-2 rounded-md border bg-muted/30 p-2.5"
                            data-testid={`${testId}-choice`}
                        >
                            {canSave && (
                                <>
                                    <label className="flex items-start gap-2 text-sm">
                                        <Checkbox
                                            checked={choice.save}
                                            disabled={busy || !onFile}
                                            onCheckedChange={(v) =>
                                                setPicked(
                                                    setSave(
                                                        choice,
                                                        v === true,
                                                        shareDefault,
                                                    ),
                                                )
                                            }
                                            data-testid={`${testId}-save`}
                                        />
                                        <span>
                                            <span className="font-medium">
                                                {t(
                                                    'library.picker.saveToLibrary',
                                                )}
                                            </span>
                                            <span className="block text-xs text-muted-foreground">
                                                {t('library.picker.saveHint')}
                                            </span>
                                        </span>
                                    </label>
                                    <label
                                        className={cn(
                                            'ml-6 flex items-start gap-2 text-sm',
                                            !choice.save && 'opacity-50',
                                        )}
                                    >
                                        <Checkbox
                                            checked={choice.share}
                                            disabled={busy || !choice.save}
                                            onCheckedChange={(v) =>
                                                setPicked(
                                                    setShare(
                                                        choice,
                                                        v === true,
                                                    ),
                                                )
                                            }
                                            data-testid={`${testId}-share`}
                                        />
                                        <span>
                                            <span className="font-medium">
                                                {t(
                                                    'library.picker.shareWithTeam',
                                                )}
                                            </span>
                                            <span className="block text-xs text-muted-foreground">
                                                {t('library.picker.shareHint')}
                                            </span>
                                        </span>
                                    </label>
                                </>
                            )}
                            {blocked && (
                                <p className="text-xs text-muted-foreground">
                                    {uploadBlocked}
                                </p>
                            )}
                            <Button
                                type="button"
                                size="sm"
                                disabled={
                                    disabled ||
                                    busy ||
                                    blocked ||
                                    access === null
                                }
                                onClick={send}
                                data-testid={`${testId}-upload`}
                            >
                                {busy ? <Spinner /> : <Upload />}
                                {t('params.media.upload')}
                            </Button>
                        </div>
                    )}
                </div>
            ) : (
                <LibraryGrid
                    kinds={kinds}
                    access={access}
                    disabled={disabled}
                    onPick={async (a) => {
                        await onAsset(a);
                        setTab('upload');
                    }}
                    testId={testId}
                />
            )}
            {error && (
                <p className="text-sm text-destructive" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

/** The library tab: the user's and the team's files of the allowed kinds. */
function LibraryGrid({
    kinds,
    access,
    disabled,
    onPick,
    testId,
}: {
    kinds: AssetKind[];
    access: boolean | null;
    disabled?: boolean;
    onPick: (a: MediaAsset) => void | Promise<void>;
    testId: string;
}) {
    const t = useT();
    const [q, setQ] = useState('');
    const [assets, setAssets] = useState<MediaAsset[] | null>(null);
    const [problem, setProblem] = useState<{ id: string; text: string } | null>(
        null,
    );
    const seq = useRef(0);
    const kind = kinds.length === 1 ? kinds[0] : undefined;

    useEffect(() => {
        if (access !== true) return;
        const n = ++seq.current;
        const h = setTimeout(
            () => {
                void listLibraryAction({ q, kind, limit: 60 }).then((r) => {
                    if (n === seq.current) setAssets(r.ok ? r.data.assets : []);
                });
            },
            q ? 250 : 0,
        );
        return () => clearTimeout(h);
    }, [q, kind, access]);

    const shown = useMemo(
        () => (assets ?? []).filter((a) => kinds.includes(a.kind)),
        [assets, kinds],
    );

    if (access === false) {
        return (
            <p className="text-sm text-muted-foreground">
                {t('library.picker.noAccess')}
            </p>
        );
    }
    const pick = async (a: MediaAsset) => {
        const use = kinds.includes(a.kind) ? a.kind : (kinds[0] ?? a.kind);
        const p = whatsappProblem(a, use);
        if (p) {
            setProblem({ id: a.id, text: limitMessage(t, p) });
            return;
        }
        setProblem(null);
        await onPick(a);
    };
    return (
        <div className="space-y-2" data-testid={`${testId}-library`}>
            <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('library.picker.search')}
                    aria-label={t('library.picker.search')}
                    className="pl-8"
                />
            </div>
            {assets === null ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Spinner /> {t('library.picker.loading')}
                </p>
            ) : shown.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('library.picker.empty', {
                        kind: kinds
                            .map((k) => inSentence(t(`library.kinds.${k}`)))
                            .join(' / '),
                    })}
                </p>
            ) : (
                <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto @md:grid-cols-4">
                    {shown.map((a) => {
                        const use = kinds.includes(a.kind)
                            ? a.kind
                            : (kinds[0] ?? a.kind);
                        const p = whatsappProblem(a, use);
                        return (
                            <button
                                key={a.id}
                                type="button"
                                disabled={disabled}
                                onClick={() => void pick(a)}
                                title={
                                    p
                                        ? limitMessage(t, p)
                                        : resizedForWhatsapp(a, use)
                                          ? `${a.name} · ${t('library.limits.resized')}`
                                          : a.name
                                }
                                data-testid={`${testId}-asset`}
                                data-name={a.name}
                                className={cn(
                                    'group overflow-hidden rounded-md border text-left transition hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                                    p && 'opacity-60',
                                )}
                            >
                                <AssetThumb
                                    asset={a}
                                    className="aspect-square w-full"
                                />
                                <span className="block truncate px-1.5 py-1 text-xs">
                                    {a.name}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
            {problem && (
                <p className="text-sm text-destructive" role="alert">
                    {problem.text}
                </p>
            )}
            <p className="text-xs text-muted-foreground">
                {kinds
                    .map(
                        (k) =>
                            `${t(`library.kinds.${k}`)} ≤ ${WHATSAPP_LIMITS[k].maxBytes / 1024 / 1024} MB`,
                    )
                    .join(' · ')}
            </p>
        </div>
    );
}
