'use client';

import { inSentence } from '@/i18n/text';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    CheckCircle2,
    Images,
    RotateCcw,
    Search,
    Upload,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FileDrop } from '@/components/ui/file-drop';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { listLibraryAction } from '@/app/(panel)/library/actions';
import {
    choiceFor,
    kindOfMime,
    pickerChoice,
    pickProblem,
    setSave,
    setShare,
    uploadPercent,
    resizedForWhatsapp,
    whatsappProblem,
    WHATSAPP_LIMITS,
    type AssetKind,
    type UploadChoice,
    folderName,
} from '@/lib/media-library';
import type { SendOptions } from '@/lib/send-file';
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
 * What a caller's handler reports: nothing (or a resolved promise) when the
 * file was taken, `{ error }` when it was not (the picker shows the message
 * with "Try again").
 */
export type PickerOutcome = void | { error: string };

/** Progress and cancelling of a caller's own upload. */
export type FileUploadOptions = SendOptions;

type Phase =
    | { at: 'idle' }
    | { at: 'uploading'; file: File; percent: number; finishing: boolean }
    | { at: 'done'; name: string; choice: UploadChoice }
    | { at: 'failed'; file: File; message: string; retry: boolean };

/**
 * Chooses a file for a WhatsApp send (template header and carousel cards,
 * inbox attachment, campaign and automation media, offer image). Two tabs:
 * "Upload" and "Library".
 *
 * A picked or dropped file uploads at once, with progress, cancel and
 * "Try again"; there is no separate upload step. "Save to library"
 * (default on for images and videos) and "Share with the team" (default:
 * the workspace setting) are chosen before the file, above the drop area;
 * left untouched, the file's own type decides (a PDF in the inbox is not
 * saved). A saved file goes through the library like an upload on the
 * library page (same checks, the "already in the library" notice, WhatsApp's
 * limits, preview); with saving off the caller's own upload runs (`onFile`,
 * e.g. straight to Meta). Library files are checked against WhatsApp's
 * limits for `kinds` when picked.
 */
export function MediaLibraryPicker({
    kinds,
    accept,
    onAsset,
    alwaysSave = false,
    onFile,
    disabled,
    uploadBlocked,
    hint,
    tab: tabProp,
    saveByDefault = true,
    testId = 'media-picker',
}: {
    /** The kinds this use accepts (one for a header, several for the inbox). */
    kinds: AssetKind[];
    accept?: string;
    /** A library file was chosen or a new file saved to the library. */
    onAsset: (a: MediaAsset) => PickerOutcome | Promise<PickerOutcome>;
    /**
     * The caller's upload of a file not saved to the library; without it
     * new files always go to the library.
     */
    /** Every upload goes to the library first (onFile: for people without it). */
    alwaysSave?: boolean;
    onFile?: (
        f: File,
        opts: FileUploadOptions,
    ) => PickerOutcome | Promise<PickerOutcome>;
    disabled?: boolean;
    /** Why the caller cannot upload a file outside the library now. */
    uploadBlocked?: string;
    hint?: React.ReactNode;
    /**
     * Shows this tab without the picker's own tab switch (the caller has
     * its own, e.g. Upload / Library / Link).
     */
    tab?: PickerTab;
    /** false: a picked file goes to the library only when asked. */
    saveByDefault?: boolean;
    testId?: string;
}) {
    const t = useT();
    const [ownTab, setTab] = useState<PickerTab>('upload');
    const tab = tabProp ?? ownTab;
    const [access, setAccess] = useState<boolean | null>(null);
    const [shareDefault, setShareDefault] = useState(true);
    // The user's own choice; null while untouched (the file's type decides).
    const [chosen, setChosen] = useState<UploadChoice | null>(null);
    const [phase, setPhase] = useState<Phase>({ at: 'idle' });
    const abort = useRef<AbortController | null>(null);

    useEffect(() => {
        let live = true;
        void librarySummary().then((s) => {
            if (!live) return;
            setAccess(s !== null);
            if (s) setShareDefault(s.settings.share_by_default);
        });
        return () => {
            live = false;
            abort.current?.abort();
        };
    }, []);

    const canSave = access === true;
    const mustSave = !onFile || alwaysSave;
    // The choice before the user touched it.
    const preset: UploadChoice | null =
        saveByDefault || mustSave ? null : { save: false, share: false };
    const shown =
        chosen ??
        preset ??
        pickerChoice(kinds, shareDefault, canSave, mustSave);
    const busy = phase.at === 'uploading';

    const kindFor = (f: File) => {
        const k = kindOfMime(f.type);
        return (k && kinds.includes(k) ? k : kinds[0]) as AssetKind;
    };

    const fail = (file: File, message: string, retry = true) =>
        setPhase({ at: 'failed', file, message, retry });

    const start = async (file: File) => {
        const choice = choiceFor(
            file.type,
            chosen ?? preset,
            shareDefault,
            canSave,
            mustSave,
        );
        const use = kindFor(file);
        const problem = pickProblem(file, use, choice.save);
        if (problem) {
            fail(file, limitMessage(t, problem), false);
            return;
        }
        if (!choice.save && uploadBlocked) {
            fail(file, uploadBlocked, false);
            return;
        }
        if (!choice.save && !onFile) {
            fail(file, t('library.picker.noAccess'), false);
            return;
        }
        abort.current?.abort();
        const ctl = new AbortController();
        abort.current = ctl;
        const live = () => abort.current === ctl && !ctl.signal.aborted;
        setPhase({ at: 'uploading', file, percent: 0, finishing: false });
        const onProgress = (fraction: number) => {
            if (!live()) return;
            setPhase({
                at: 'uploading',
                file,
                percent: uploadPercent(fraction),
                finishing: fraction >= 1,
            });
        };
        const finishing = () => {
            if (live())
                setPhase({
                    at: 'uploading',
                    file,
                    percent: 99,
                    finishing: true,
                });
        };
        try {
            let outcome: PickerOutcome;
            if (choice.save) {
                const r = await uploadToLibrary(
                    file,
                    choice,
                    {},
                    { signal: ctl.signal, onProgress },
                );
                if (!live()) return;
                if (!r.ok) {
                    if (r.aborted) return;
                    fail(file, r.message || t('common.somethingWentWrong'));
                    return;
                }
                if (r.deduplicated) {
                    toast.info(
                        t('library.existsIn', {
                            name: r.asset.name,
                            folder:
                                folderName(r.asset.folder) ||
                                t('library.noFolder'),
                        }),
                    );
                }
                const p = whatsappProblem(r.asset, use);
                if (p) {
                    fail(file, limitMessage(t, p), false);
                    return;
                }
                finishing();
                outcome = await onAsset(r.asset);
            } else {
                outcome = await onFile!(file, {
                    signal: ctl.signal,
                    onProgress,
                });
            }
            if (!live()) return;
            if (outcome && 'error' in outcome) {
                fail(file, outcome.error);
                return;
            }
            setPhase({ at: 'done', name: file.name, choice });
        } catch (e) {
            if (!live()) return;
            fail(
                file,
                e instanceof Error && e.message
                    ? e.message
                    : t('common.somethingWentWrong'),
            );
        } finally {
            if (abort.current === ctl) abort.current = null;
        }
    };

    const cancel = () => {
        abort.current?.abort();
        abort.current = null;
        setPhase({ at: 'idle' });
        toast.info(t('library.picker.cancelled'));
    };

    const blocked = !shown.save && !!uploadBlocked;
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
                    {canSave && (
                        <div
                            className="space-y-2 rounded-md border bg-muted/30 p-2.5"
                            data-testid={`${testId}-choice`}
                        >
                            <label className="flex items-start gap-2 text-sm">
                                <Checkbox
                                    checked={shown.save}
                                    disabled={busy || disabled || mustSave}
                                    onCheckedChange={(v) =>
                                        setChosen(
                                            setSave(
                                                shown,
                                                v === true,
                                                shareDefault,
                                            ),
                                        )
                                    }
                                    data-testid={`${testId}-save`}
                                />
                                <span>
                                    <span className="font-medium">
                                        {t('library.picker.saveToLibrary')}
                                    </span>
                                    <span className="block text-xs text-muted-foreground">
                                        {t('library.picker.saveHint')}
                                    </span>
                                </span>
                            </label>
                            <label
                                className={cn(
                                    'ml-6 flex items-start gap-2 text-sm',
                                    !shown.save && 'opacity-50',
                                )}
                            >
                                <Checkbox
                                    checked={shown.share}
                                    disabled={busy || disabled || !shown.save}
                                    onCheckedChange={(v) =>
                                        setChosen(setShare(shown, v === true))
                                    }
                                    data-testid={`${testId}-share`}
                                />
                                <span>
                                    <span className="font-medium">
                                        {t('library.picker.shareWithTeam')}
                                    </span>
                                    <span className="block text-xs text-muted-foreground">
                                        {t('library.picker.shareHint')}
                                    </span>
                                </span>
                            </label>
                            <p className="text-xs text-muted-foreground">
                                {t('library.picker.decideFirst')}
                            </p>
                        </div>
                    )}
                    {blocked && (
                        <p className="text-xs text-muted-foreground">
                            {uploadBlocked}
                        </p>
                    )}
                    <FileDrop
                        compact
                        accept={accept}
                        file={null}
                        disabled={disabled || busy || blocked}
                        onFile={(f) => {
                            if (f) void start(f);
                        }}
                        hint={hint ?? t('library.picker.autoHint')}
                    />
                    <UploadStatus
                        phase={phase}
                        testId={testId}
                        onCancel={cancel}
                        onRetry={(f) => void start(f)}
                        onDismiss={() => setPhase({ at: 'idle' })}
                    />
                </div>
            ) : (
                <LibraryGrid
                    kinds={kinds}
                    access={access}
                    disabled={disabled}
                    onPick={async (a) => {
                        const outcome = await onAsset(a);
                        if (outcome && 'error' in outcome) return outcome;
                        setTab('upload');
                        setPhase({ at: 'idle' });
                    }}
                    testId={testId}
                />
            )}
        </div>
    );
}

/** The state of the picked file: progress, done, or why it failed. */
function UploadStatus({
    phase,
    testId,
    onCancel,
    onRetry,
    onDismiss,
}: {
    phase: Phase;
    testId: string;
    onCancel: () => void;
    onRetry: (f: File) => void;
    onDismiss: () => void;
}) {
    const t = useT();
    if (phase.at === 'idle') return null;
    if (phase.at === 'uploading') {
        return (
            <div
                className="space-y-1.5 rounded-md border p-2.5"
                data-testid={`${testId}-progress`}
                aria-live="polite"
            >
                <div className="flex items-center gap-2 text-sm">
                    <Spinner />
                    <span className="min-w-0 flex-1 truncate">
                        {phase.finishing
                            ? t('library.picker.finishing', {
                                  name: phase.file.name,
                              })
                            : t('library.picker.uploadingFile', {
                                  name: phase.file.name,
                                  percent: phase.percent,
                              })}
                    </span>
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={onCancel}
                        data-testid={`${testId}-cancel`}
                    >
                        <X /> {t('library.picker.cancel')}
                    </Button>
                </div>
                <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={phase.percent}
                    aria-label={phase.file.name}
                    className="h-1.5 overflow-hidden rounded-full bg-muted"
                >
                    <div
                        className={cn(
                            'h-full bg-primary transition-[width]',
                            phase.finishing && 'animate-pulse',
                        )}
                        style={{ width: `${Math.max(phase.percent, 3)}%` }}
                    />
                </div>
            </div>
        );
    }
    if (phase.at === 'done') {
        return (
            <p
                className="flex items-center gap-2 rounded-md bg-emerald-500/10 px-2.5 py-1.5 text-sm text-emerald-800 dark:text-emerald-300"
                data-testid={`${testId}-done`}
                role="status"
            >
                <CheckCircle2 className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                    {t(
                        phase.choice.share
                            ? 'library.picker.doneShared'
                            : phase.choice.save
                              ? 'library.picker.doneSaved'
                              : 'library.picker.doneOnly',
                        { name: phase.name },
                    )}
                </span>
            </p>
        );
    }
    return (
        <div
            className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-2.5"
            data-testid={`${testId}-failed`}
        >
            <p className="text-sm text-destructive" role="alert">
                {phase.message}
            </p>
            <div className="flex flex-wrap gap-2">
                {phase.retry && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onRetry(phase.file)}
                        data-testid={`${testId}-retry`}
                    >
                        <RotateCcw /> {t('library.picker.retry')}
                    </Button>
                )}
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onDismiss}
                >
                    {t('library.picker.another')}
                </Button>
            </div>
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
    onPick: (a: MediaAsset) => PickerOutcome | Promise<PickerOutcome>;
    testId: string;
}) {
    const t = useT();
    const [q, setQ] = useState('');
    const [folders, setFolders] = useState<string[]>([]);
    // "all", or "in:<path>" ("in:" = in no folder).
    const [place, setPlace] = useState('all');
    const [assets, setAssets] = useState<MediaAsset[] | null>(null);
    const [problem, setProblem] = useState<{ id: string; text: string } | null>(
        null,
    );
    const seq = useRef(0);
    const kind = kinds.length === 1 ? kinds[0] : undefined;

    useEffect(() => {
        let live = true;
        void librarySummary().then((s) => {
            if (live && s) setFolders(s.folders);
        });
        return () => {
            live = false;
        };
    }, []);

    useEffect(() => {
        if (access !== true) return;
        const n = ++seq.current;
        const folder = place === 'all' ? undefined : place.slice(3);
        const h = setTimeout(
            () => {
                void listLibraryAction({ q, kind, folder, limit: 60 }).then(
                    (r) => {
                        if (n === seq.current)
                            setAssets(r.ok ? r.data.assets : []);
                    },
                );
            },
            q ? 250 : 0,
        );
        return () => clearTimeout(h);
    }, [q, kind, place, access]);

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
        try {
            const outcome = await onPick(a);
            if (outcome && 'error' in outcome)
                setProblem({ id: a.id, text: outcome.error });
        } catch (e) {
            setProblem({
                id: a.id,
                text:
                    e instanceof Error && e.message
                        ? e.message
                        : t('common.somethingWentWrong'),
            });
        }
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
            {folders.length > 0 && (
                <Select value={place} onValueChange={setPlace}>
                    <SelectTrigger
                        className="w-full"
                        aria-label={t('library.picker.folder')}
                        data-testid={`${testId}-folder`}
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">
                            {t('library.picker.allFolders')}
                        </SelectItem>
                        <SelectItem value="in:">
                            {t('library.noFolder')}
                        </SelectItem>
                        {folders.map((f) => (
                            <SelectItem key={f} value={`in:${f}`}>
                                {f.split('/').join(' / ')}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            )}
            {assets === null ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Spinner /> {t('library.picker.loading')}
                </p>
            ) : shown.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t(
                        q.trim() || place !== 'all'
                            ? 'library.picker.emptyHere'
                            : 'library.picker.empty',
                        {
                            kind: kinds
                                .map((k) => inSentence(t(`library.kinds.${k}`)))
                                .join(' / '),
                        },
                    )}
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
