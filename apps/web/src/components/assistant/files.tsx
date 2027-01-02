'use client';

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type DragEvent,
    type ReactNode,
} from 'react';
import {
    CircleAlert,
    Clock,
    Download,
    FileSpreadsheet,
    FileText,
    FileType,
    ImageIcon,
    UploadCloud,
    X,
    type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { useFormatDateTime } from '@/components/display-preferences';
import { useRealtimeEvents } from '@/components/realtime';
import { buttonVariants } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import {
    ACCEPT,
    fileBadge,
    fileKind,
    pastedName,
    problemOf,
    working,
    type AssistantFile,
    type FileKind,
} from '@/lib/assistant-files';
import { formatBytes } from '@/lib/plan';
import { sendFile } from '@/lib/send-file';
import { cn } from '@/lib/utils';
import { ImageViewer } from './image-viewer';
import { assistantFileAction, removeAssistantFileAction } from './actions';

/** Colour and icon of a kind of file, the same everywhere in the chat. */
const LOOK: Record<FileKind, { icon: LucideIcon; tile: string }> = {
    image: {
        icon: ImageIcon,
        tile: 'bg-violet-500/12 text-violet-600 dark:text-violet-300',
    },
    pdf: {
        icon: FileText,
        tile: 'bg-red-500/12 text-red-600 dark:text-red-300',
    },
    sheet: {
        icon: FileSpreadsheet,
        tile: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    },
    doc: {
        icon: FileText,
        tile: 'bg-blue-500/12 text-blue-600 dark:text-blue-300',
    },
    text: { icon: FileType, tile: 'bg-muted text-muted-foreground' },
};

const href = (id: string) => `/bff/assistant/files/${encodeURIComponent(id)}`;

function Tile({
    mime,
    name,
    className,
    children,
}: {
    mime: string;
    name: string;
    className?: string;
    children?: ReactNode;
}) {
    const { icon: Icon, tile } = LOOK[fileKind(mime, name)];
    return (
        <span
            aria-hidden
            className={cn(
                'relative flex size-10 shrink-0 items-center justify-center rounded-lg',
                tile,
                className,
            )}
        >
            {children || <Icon className="size-5" />}
        </span>
    );
}

// ── Giving files ──────────────────────────────────────────────────────────

export type GivenFile = {
    key: string;
    name: string;
    size: number;
    mime: string;
    /** A local address of a picture. */
    preview?: string;
    status: 'uploading' | 'reading' | 'ready' | 'failed';
    progress: number;
    file?: AssistantFile;
    problem?: string;
};

/**
 * The files waiting beside the message: each uploads at once and is read by
 * the server; the message goes when none is at work any more.
 */
export function useGivenFiles(limits: {
    max: number;
    bytes: number;
    readsImages: boolean | undefined;
}) {
    const t = useT();
    const locale = useLocale();
    const [files, setFiles] = useState<GivenFile[]>([]);
    const current = useRef(files);
    const aborts = useRef(new Map<string, AbortController>());
    const set = useCallback((next: GivenFile[]) => {
        current.current = next;
        setFiles(next);
    }, []);
    const patch = useCallback(
        (key: string, change: Partial<GivenFile>) =>
            set(
                current.current.map((f) =>
                    f.key === key ? { ...f, ...change } : f,
                ),
            ),
        [set],
    );

    const run = useCallback(
        async (key: string, file: File, name: string) => {
            const ctrl = new AbortController();
            aborts.current.set(key, ctrl);
            const sent = await sendFile<AssistantFile>(
                `/bff/assistant-upload?filename=${encodeURIComponent(name)}`,
                file,
                {
                    signal: ctrl.signal,
                    onProgress: (progress) => patch(key, { progress }),
                },
            );
            if (!sent.ok) {
                if (!sent.aborted)
                    patch(key, {
                        status: 'failed',
                        problem: sent.message || t('assistant.errors.network'),
                    });
                return;
            }
            patch(key, { status: 'reading', file: sent.data });
            let missed = 0;
            for (let wait = 500; !ctrl.signal.aborted; wait = 1000) {
                await new Promise((r) => setTimeout(r, wait));
                if (ctrl.signal.aborted) return;
                const r = await assistantFileAction(sent.data.id);
                if (!r.ok) {
                    if (++missed < 5) continue;
                    patch(key, {
                        status: 'failed',
                        problem: t('assistant.errors.network'),
                    });
                    return;
                }
                missed = 0;
                if (working(r.data.status)) continue;
                const failed = r.data.status !== 'ready';
                patch(key, {
                    status: failed ? 'failed' : 'ready',
                    file: r.data,
                    problem: failed
                        ? t(
                              `assistant.files.problems.${problemOf(r.data.problem)}`,
                          )
                        : undefined,
                });
                return;
            }
        },
        [patch, t],
    );

    const add = useCallback(
        (list: File[]) => {
            const room = limits.max - current.current.length;
            if (list.length > room)
                toast.error(
                    t('assistant.files.tooMany', { count: limits.max }),
                );
            const next = list.slice(0, Math.max(0, room)).flatMap((file) => {
                const name = pastedName(file.name, file.type, new Date());
                if (file.size > limits.bytes) {
                    toast.error(
                        t('assistant.files.tooLarge', {
                            name,
                            size: formatBytes(limits.bytes, locale),
                        }),
                    );
                    return [];
                }
                const given: GivenFile = {
                    key: crypto.randomUUID(),
                    name,
                    size: file.size,
                    mime: file.type,
                    preview: file.type.startsWith('image/')
                        ? URL.createObjectURL(file)
                        : undefined,
                    status: 'uploading',
                    progress: 0,
                };
                return [{ given, file }];
            });
            if (!next.length) return;
            set([...current.current, ...next.map((n) => n.given)]);
            for (const n of next) void run(n.given.key, n.file, n.given.name);
        },
        [limits.max, limits.bytes, locale, run, set, t],
    );

    const drop = useCallback((f: GivenFile) => {
        aborts.current.get(f.key)?.abort();
        aborts.current.delete(f.key);
        if (f.preview) URL.revokeObjectURL(f.preview);
    }, []);

    const remove = useCallback(
        (key: string) => {
            const f = current.current.find((x) => x.key === key);
            if (!f) return;
            drop(f);
            set(current.current.filter((x) => x.key !== key));
            if (f.file) void removeAssistantFileAction(f.file.id);
        },
        [drop, set],
    );

    /** Hands the files over to a message: they are no longer waiting here. */
    const take = useCallback((): AssistantFile[] => {
        const given = current.current.flatMap((f) => (f.file ? [f.file] : []));
        current.current.forEach(drop);
        set([]);
        return given;
    }, [drop, set]);

    useEffect(() => {
        const all = aborts.current;
        return () => {
            all.forEach((c) => c.abort());
            current.current.forEach(
                (f) => f.preview && URL.revokeObjectURL(f.preview),
            );
        };
    }, []);

    return {
        files,
        add,
        remove,
        take,
        busy: files.some(
            (f) => f.status === 'uploading' || f.status === 'reading',
        ),
        // One that never reached the server cannot go with the message.
        sendable: files.some((f) => f.file),
        blind:
            limits.readsImages === false &&
            files.some((f) => fileKind(f.mime, f.name) === 'image'),
    };
}

/** Opens the system's file dialog. */
export function chooseFiles(onFiles: (files: File[]) => void) {
    const el = document.createElement('input');
    el.setAttribute('type', 'file');
    el.accept = ACCEPT;
    el.multiple = true;
    el.onchange = () => onFiles([...(el.files ?? [])]);
    el.click();
}

/** The files above the message field. */
export function GivenFiles({
    files,
    onRemove,
}: {
    files: GivenFile[];
    onRemove: (key: string) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const [viewed, setViewed] = useState<string | null>(null);
    if (files.length === 0) return null;
    return (
        <>
            <ul
                className="flex flex-wrap gap-2 px-1 pt-1 pb-2"
                aria-label={t('assistant.files.given')}
                data-testid="assistant-given-files"
            >
                {files.map((f) => {
                    const busy =
                        f.status === 'uploading' || f.status === 'reading';
                    const state =
                        f.status === 'uploading'
                            ? t('assistant.files.uploading', {
                                  percent: Math.round(f.progress * 100),
                              })
                            : f.status === 'reading'
                              ? t('assistant.files.reading')
                              : f.status === 'failed'
                                ? f.problem
                                : f.file?.problem === 'truncated'
                                  ? t('assistant.files.truncated')
                                  : `${fileBadge(f.mime, f.name)} · ${formatBytes(f.size, locale)}`;
                    const removes = t('assistant.files.remove', {
                        name: f.name,
                    });
                    // A picture shows itself at once; one that failed says why.
                    if (f.preview && f.status !== 'failed')
                        return (
                            <li
                                key={f.key}
                                data-status={f.status}
                                className="relative size-20"
                            >
                                <button
                                    type="button"
                                    onClick={() => setViewed(f.key)}
                                    aria-label={t('assistant.viewer.open', {
                                        name: f.name,
                                    })}
                                    title={f.name}
                                    className="relative size-full overflow-hidden rounded-xl border outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                >
                                    {/* A local object URL of the chosen file. */}
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={f.preview}
                                        alt=""
                                        className="size-full object-cover"
                                    />
                                    {busy && (
                                        <span
                                            aria-hidden
                                            className="absolute inset-0 flex items-end bg-black/45 p-2"
                                        >
                                            <span className="h-1 w-full overflow-hidden rounded-full bg-white/40">
                                                <span
                                                    className={cn(
                                                        'block h-full origin-left rounded-full bg-white transition-transform',
                                                        f.status ===
                                                            'reading' &&
                                                            'animate-pulse motion-reduce:animate-none',
                                                    )}
                                                    style={{
                                                        transform: `scaleX(${f.status === 'reading' ? 1 : f.progress})`,
                                                    }}
                                                />
                                            </span>
                                        </span>
                                    )}
                                </button>
                                <span role="status" className="sr-only">
                                    {`${f.name}: ${state}`}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => onRemove(f.key)}
                                    aria-label={removes}
                                    className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-foreground text-background shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                                >
                                    <X className="size-3.5" />
                                </button>
                            </li>
                        );
                    return (
                        <li
                            key={f.key}
                            data-status={f.status}
                            className={cn(
                                'relative flex w-60 max-w-full items-center gap-2.5 overflow-hidden rounded-xl border bg-card p-2 pr-8',
                                f.status === 'failed' &&
                                    'border-destructive/40 bg-destructive/5',
                            )}
                        >
                            <Tile mime={f.mime} name={f.name}>
                                {busy && <Spinner className="size-4" />}
                            </Tile>
                            <span className="min-w-0 flex-1">
                                <span
                                    className="block truncate text-xs font-medium"
                                    title={f.name}
                                >
                                    {f.name}
                                </span>
                                <span
                                    role={
                                        f.status === 'failed'
                                            ? 'alert'
                                            : 'status'
                                    }
                                    title={state}
                                    className={cn(
                                        'line-clamp-2 text-[11px] leading-snug',
                                        f.status === 'failed'
                                            ? 'text-destructive'
                                            : 'text-muted-foreground',
                                    )}
                                >
                                    {state}
                                </span>
                            </span>
                            <button
                                type="button"
                                onClick={() => onRemove(f.key)}
                                aria-label={removes}
                                className="absolute top-1.5 right-1.5 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                                <X className="size-3.5" />
                            </button>
                            {f.status === 'uploading' && (
                                <span
                                    aria-hidden
                                    className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary transition-transform"
                                    style={{
                                        transform: `scaleX(${f.progress})`,
                                    }}
                                />
                            )}
                        </li>
                    );
                })}
            </ul>
            <ImageViewer
                images={files.flatMap((f) =>
                    f.preview && f.status !== 'failed'
                        ? [
                              {
                                  key: f.key,
                                  name: f.name,
                                  src: f.preview,
                                  detail: `${fileBadge(f.mime, f.name)} · ${formatBytes(f.size, locale)}`,
                              },
                          ]
                        : [],
                )}
                current={viewed}
                onShow={setViewed}
                onRemove={onRemove}
            />
        </>
    );
}

/** Takes files dropped anywhere on the chat and says so while they hover. */
export function DropArea({
    enabled,
    onFiles,
    className,
    children,
    ...props
}: {
    enabled: boolean;
    onFiles: (files: File[]) => void;
    className?: string;
    children: ReactNode;
} & Omit<React.ComponentProps<'div'>, 'onDrop'>) {
    const t = useT();
    const [over, setOver] = useState(false);
    // Entering a child leaves its parent: count, do not toggle.
    const depth = useRef(0);
    const has = (e: DragEvent) =>
        enabled && e.dataTransfer.types.includes('Files');
    return (
        <div
            className={cn('relative', className)}
            onDragEnter={(e) => {
                if (!has(e)) return;
                e.preventDefault();
                depth.current++;
                setOver(true);
            }}
            onDragOver={(e) => {
                if (has(e)) e.preventDefault();
            }}
            onDragLeave={(e) => {
                if (!has(e)) return;
                depth.current = Math.max(0, depth.current - 1);
                if (depth.current === 0) setOver(false);
            }}
            onDrop={(e) => {
                if (!has(e)) return;
                e.preventDefault();
                depth.current = 0;
                setOver(false);
                onFiles([...e.dataTransfer.files]);
            }}
            {...props}
        >
            {children}
            {over && (
                <div
                    className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary/60 bg-background/90 text-center backdrop-blur-sm"
                    data-testid="assistant-drop"
                >
                    <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <UploadCloud className="size-7" />
                    </span>
                    <span className="grid gap-1 px-6">
                        <span className="text-sm font-semibold">
                            {t('assistant.files.drop')}
                        </span>
                        <span className="text-xs text-muted-foreground">
                            {t('assistant.files.kinds')}
                        </span>
                    </span>
                </div>
            )}
        </div>
    );
}

// ── Files of messages ─────────────────────────────────────────────────────

/** Files the member sent, over their message. */
export function SentFiles({ files }: { files: AssistantFile[] }) {
    const t = useT();
    const locale = useLocale();
    if (files.length === 0) return null;
    return (
        <ul
            className="mb-1.5 flex flex-wrap justify-end gap-2"
            data-testid="assistant-sent-files"
        >
            {files.map((f) => {
                const failed = f.status === 'failed';
                const picture =
                    fileKind(f.mime_type, f.name) === 'image' && !failed;
                return (
                    <li key={f.id} className="max-w-full">
                        <a
                            href={href(f.id)}
                            target="_blank"
                            rel="noopener"
                            title={f.name}
                            className={cn(
                                'flex max-w-full overflow-hidden rounded-xl border bg-card text-left transition-colors hover:border-primary/40',
                                !picture && 'w-56 items-center gap-2.5 p-2',
                            )}
                        >
                            {picture ? (
                                // Same-origin BFF download of the member's picture.
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={href(f.id)}
                                    alt={f.name}
                                    loading="lazy"
                                    className="h-32 max-w-56 object-cover"
                                />
                            ) : (
                                <>
                                    <Tile mime={f.mime_type} name={f.name} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-xs font-medium">
                                            {f.name}
                                        </span>
                                        <span
                                            className={cn(
                                                'block truncate text-[11px] text-muted-foreground',
                                                failed && 'text-destructive',
                                            )}
                                        >
                                            {failed
                                                ? t('assistant.files.notRead')
                                                : f.problem === 'truncated'
                                                  ? t(
                                                        'assistant.files.truncated',
                                                    )
                                                  : `${fileBadge(f.mime_type, f.name)} · ${formatBytes(f.size_bytes, locale)}`}
                                        </span>
                                    </span>
                                </>
                            )}
                        </a>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * A file the assistant prepared: what it is, and a download as soon as it
 * is ready. A large one is finished in the background; the card follows it.
 */
export function PreparedFile({ file }: { file: AssistantFile }) {
    const t = useT();
    const locale = useLocale();
    const formatDateTime = useFormatDateTime();
    const [fresh, setFresh] = useState<AssistantFile | null>(null);
    const f = fresh ?? file;
    const busy = working(f.status);
    const look = useCallback(async () => {
        const r = await assistantFileAction(file.id);
        if (r.ok) setFresh(r.data);
    }, [file.id]);
    useEffect(() => {
        if (!busy) return;
        const i = setInterval(() => void look(), 5000);
        return () => clearInterval(i);
    }, [busy, look]);
    useRealtimeEvents((_, e) => {
        if (e.type === 'assistant.file' && e.file_id === file.id) void look();
    });
    const ready = f.status === 'ready';
    const facts = [
        fileBadge(f.mime_type, f.name),
        ...(f.rows !== undefined
            ? [t('assistant.files.rows', { count: f.rows })]
            : []),
        ...(f.size_bytes > 0 ? [formatBytes(f.size_bytes, locale)] : []),
    ].join(' · ');
    return (
        <div
            className="@container my-2 max-w-md overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs"
            data-testid="assistant-file"
            data-status={f.status}
        >
            <div className="flex flex-wrap items-center gap-3 p-3 @sm:flex-nowrap">
                <Tile
                    mime={f.mime_type}
                    name={f.name}
                    className={cn(
                        'size-12 rounded-xl',
                        !ready && !busy && 'opacity-50 grayscale',
                    )}
                />
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold break-words">
                        {f.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {busy ? t('assistant.files.preparing') : facts}
                    </p>
                </div>
                {ready && (
                    <a
                        href={href(f.id)}
                        download={f.name}
                        className={cn(
                            buttonVariants({ size: 'sm' }),
                            'w-full @sm:w-auto',
                        )}
                        data-testid="assistant-download"
                    >
                        <Download /> {t('assistant.files.download')}
                    </a>
                )}
                {busy && <Spinner className="size-5 text-primary" />}
            </div>
            {busy && (
                <div aria-hidden className="h-1 overflow-hidden bg-primary/10">
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-primary/60 motion-reduce:animate-none" />
                </div>
            )}
            {(busy || !ready || f.partial || f.expires_at) && (
                <p
                    className={cn(
                        'flex items-start gap-1.5 border-t bg-muted/40 px-3 py-2 text-xs text-muted-foreground',
                        ready && f.partial && 'text-foreground',
                        f.status === 'failed' && 'text-destructive',
                    )}
                >
                    {f.status === 'failed' || (ready && f.partial) ? (
                        <CircleAlert
                            aria-hidden
                            className="mt-px size-3.5 shrink-0"
                        />
                    ) : (
                        <Clock
                            aria-hidden
                            className="mt-px size-3.5 shrink-0"
                        />
                    )}
                    <span>
                        {busy
                            ? t('assistant.files.preparingHint')
                            : f.status === 'expired'
                              ? t('assistant.files.expired')
                              : f.status === 'failed'
                                ? t(
                                      `assistant.files.problems.${problemOf(f.problem)}`,
                                  )
                                : [
                                      f.partial && f.rows !== undefined
                                          ? t('assistant.files.partial', {
                                                count: f.rows,
                                            })
                                          : '',
                                      f.expires_at
                                          ? t('assistant.files.until', {
                                                date: formatDateTime(
                                                    f.expires_at,
                                                ),
                                            })
                                          : '',
                                  ]
                                      .filter(Boolean)
                                      .join(' ')}
                    </span>
                </p>
            )}
        </div>
    );
}
