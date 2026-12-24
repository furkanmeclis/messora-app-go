'use client';

import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Camera, FileText, Paperclip, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import { allowedType, formatBytes, isPreviewable } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

export type Limits = Schemas['SupportAttachmentLimits'];

/** An uploaded file waiting to be sent, with a local preview for images. */
export type Pending = {
    id: string;
    filename: string;
    size: number;
    contentType: string;
    preview?: string;
};

/**
 * Captures the screen (the tab the person picks, the current one when the
 * browser offers it) as a PNG. Throws when the browser cannot capture.
 */
export async function captureScreen(): Promise<Blob> {
    const stream = await openCapture();
    try {
        return await grabFrame(stream);
    } finally {
        stream.getTracks().forEach((t) => t.stop());
    }
}

/** Asks which screen to share; the stream gives any number of pictures. */
export async function openCapture(): Promise<MediaStream> {
    const md = navigator.mediaDevices;
    if (!md?.getDisplayMedia) throw new Error('unsupported');
    return md.getDisplayMedia({
        video: true,
        audio: false,
        preferCurrentTab: true,
    } as DisplayMediaStreamOptions);
}

/** A picture of what the stream shows now, as a PNG. */
export async function grabFrame(stream: MediaStream): Promise<Blob> {
    const video = document.createElement('video');
    try {
        video.srcObject = stream;
        video.muted = true;
        await video.play();
        await new Promise((r) => setTimeout(r, 150));
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d')?.drawImage(video, 0, 0);
        return await new Promise<Blob>((res, rej) =>
            canvas.toBlob(
                (b) => (b ? res(b) : rej(new Error('empty'))),
                'image/png',
            ),
        );
    } finally {
        video.srcObject = null;
    }
}

/** "screenshot-2026-01-31-10-20-30.png" */
export function screenshotName(ext = 'png'): string {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return `screenshot-${stamp}.${ext}`;
}

export function canCapture(): boolean {
    return (
        typeof navigator !== 'undefined' &&
        !!navigator.mediaDevices?.getDisplayMedia
    );
}

/**
 * Uploads files at once to `uploadUrl` with the platform's limits and adds
 * them to `value`. The ids go with the send.
 */
export function useUploads({
    uploadUrl,
    limits,
    value,
    onChange,
    max,
}: {
    uploadUrl: string;
    limits: Limits | null;
    value: Pending[];
    onChange: (v: Pending[]) => void;
    max?: number;
}) {
    const t = useT();
    const locale = useLocale();
    const [busy, setBusy] = useState(false);
    const limit = limits
        ? Math.min(max ?? limits.max_files, limits.max_files)
        : 0;
    const size = formatBytes(limits?.max_bytes ?? 0, locale);
    const current = useRef(value);
    useEffect(() => {
        current.current = value;
    }, [value]);

    const upload = async (files: { blob: Blob; name: string }[]) => {
        if (!limits) return;
        const room = limit - current.current.length;
        if (files.length > room) {
            toast.error(t('support.form.tooMany', { count: limit }));
            files = files.slice(0, Math.max(0, room));
        }
        setBusy(true);
        try {
            for (const f of files) {
                const type = f.blob.type || 'application/octet-stream';
                if (f.blob.size > limits.max_bytes) {
                    toast.error(
                        t('support.form.tooLarge', { name: f.name, size }),
                    );
                    continue;
                }
                if (f.blob.type && !allowedType(type, limits.allowed_types)) {
                    toast.error(t('support.form.badType', { name: f.name }));
                    continue;
                }
                const res = await fetch(
                    `${uploadUrl}?filename=${encodeURIComponent(f.name)}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': type },
                        body: f.blob,
                    },
                );
                const body = (await res.json().catch(() => null)) as {
                    data?: Schemas['SupportAttachment'];
                    error?: { message?: string };
                } | null;
                if (!res.ok || !body?.data) {
                    toast.error(body?.error?.message ?? `HTTP ${res.status}`);
                    continue;
                }
                const a = body.data;
                const next: Pending = {
                    id: a.id,
                    filename: a.filename,
                    size: a.size_bytes,
                    contentType: a.content_type,
                    preview: a.content_type.startsWith('image/')
                        ? URL.createObjectURL(f.blob)
                        : undefined,
                };
                current.current = [...current.current, next];
                onChange(current.current);
            }
        } finally {
            setBusy(false);
        }
    };

    return { upload, busy, limit, size, current };
}

/**
 * Attachment controls: "Add screenshot" (screen capture where supported,
 * else an image file) and "Attach file", with the platform's limits. Files
 * upload at once to `uploadUrl` (a BFF route); the ids go with the send.
 */
export function AttachmentPicker({
    uploadUrl,
    limits,
    value,
    onChange,
    max,
    screenshotLabel,
    pasteRef,
    onScreenshot,
    keepPreviews = false,
}: {
    uploadUrl: string;
    limits: Limits;
    value: Pending[];
    onChange: (v: Pending[]) => void;
    /** Fewer files than the platform allows (feedback: 3). */
    max?: number;
    screenshotLabel?: string;
    /**
     * Receives a function that uploads files pasted or dropped elsewhere
     * (the editor's onPasteFiles), with the same checks as picked files.
     */
    pasteRef?: React.Ref<((files: File[]) => void) | null>;
    /** Takes the screenshot over, where the browser can capture. */
    onScreenshot?: () => void;
    /** The caller keeps `value` past this picker and frees the previews. */
    keepPreviews?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const { upload, busy, limit, size, current } = useUploads({
        uploadUrl,
        limits,
        value,
        onChange,
        max,
    });

    useEffect(
        () => () => {
            if (keepPreviews) return;
            current.current.forEach(
                (p) => p.preview && URL.revokeObjectURL(p.preview),
            );
        },
        [current, keepPreviews],
    );

    useImperativeHandle(pasteRef, () => (list: File[]) => {
        void upload(
            list.map((f) => ({
                blob: f,
                // A pasted screenshot arrives as "image.png".
                name:
                    !f.name || /^image\.(png|jpe?g|gif|webp)$/i.test(f.name)
                        ? screenshotName(
                              (f.type.split('/')[1] || 'png').replace(
                                  'jpeg',
                                  'jpg',
                              ),
                          )
                        : f.name,
            })),
        );
    });

    const screenshot = async () => {
        if (!canCapture()) {
            toast.info(t('support.form.captureUnsupported'));
            choose('image/*', false);
            return;
        }
        if (onScreenshot) {
            onScreenshot();
            return;
        }
        const id = toast.loading(t('support.form.capturing'));
        try {
            const blob = await captureScreen();
            toast.dismiss(id);
            await upload([{ blob, name: screenshotName() }]);
        } catch {
            toast.dismiss(id);
            toast.error(t('support.form.captureFailed'));
        }
    };

    const remove = (p: Pending) => {
        if (p.preview) URL.revokeObjectURL(p.preview);
        onChange(value.filter((x) => x.id !== p.id));
    };

    const pick = (list: FileList | null) => {
        if (!list) return;
        void upload([...list].map((f) => ({ blob: f, name: f.name })));
    };
    // The system file dialog, without a native control in the page.
    const choose = (accept: string, multiple: boolean) => {
        const el = document.createElement('input');
        el.setAttribute('type', 'file');
        el.accept = accept;
        el.multiple = multiple;
        el.onchange = () => pick(el.files);
        el.click();
    };

    return (
        <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || value.length >= limit}
                    onClick={() => void screenshot()}
                    data-testid="support-screenshot"
                >
                    <Camera />
                    {screenshotLabel ?? t('support.form.screenshot')}
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || value.length >= limit}
                    onClick={() => choose(limits.allowed_types.join(','), true)}
                >
                    <Paperclip />
                    {t('support.form.upload')}
                </Button>
                {busy && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Spinner /> {t('support.form.uploading')}
                    </span>
                )}
                <span className="text-xs text-muted-foreground">
                    {t('support.form.attachHint', { count: limit, size })}
                </span>
            </div>
            {value.length > 0 && (
                <ul
                    className="flex flex-wrap gap-2"
                    data-testid="support-pending"
                >
                    {value.map((p) => (
                        <li
                            key={p.id}
                            className="group relative flex items-center gap-2 rounded-lg border bg-muted/40 p-1.5 pr-8 text-xs"
                        >
                            {p.preview ? (
                                // A local object URL of the chosen file.
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={p.preview}
                                    alt=""
                                    className="size-10 rounded object-cover"
                                />
                            ) : (
                                <FileText className="size-5 text-muted-foreground" />
                            )}
                            <span className="grid max-w-44">
                                <span className="truncate font-medium">
                                    {p.filename}
                                </span>
                                <span className="text-muted-foreground">
                                    {formatBytes(p.size, locale)}
                                </span>
                            </span>
                            <button
                                type="button"
                                onClick={() => remove(p)}
                                aria-label={t('support.form.remove', {
                                    name: p.filename,
                                })}
                                className="absolute top-1 right-1 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                                <X className="size-3.5" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/**
 * A sent attachment: an image thumbnail or a file chip, opening the file;
 * with `onPreview` it opens a preview on the page instead.
 */
export function AttachmentChip({
    a,
    href,
    onPreview,
}: {
    a: Schemas['SupportAttachment'];
    href: string;
    onPreview?: () => void;
}) {
    const locale = useLocale();
    const className =
        'flex items-center gap-2 rounded-lg border bg-background p-1.5 pr-3 text-left text-xs hover:bg-muted';
    const content = (
        <>
            {isPreviewable(a.content_type) ? (
                // Same-origin BFF download of an uploaded image.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={href}
                    alt={a.filename}
                    className="size-12 rounded object-cover"
                    loading="lazy"
                />
            ) : (
                <FileText className="size-5 text-muted-foreground" />
            )}
            <span className="grid max-w-48">
                <span className="truncate font-medium">{a.filename}</span>
                <span className="text-muted-foreground">
                    {formatBytes(a.size_bytes, locale)}
                </span>
            </span>
        </>
    );
    return onPreview ? (
        <button
            type="button"
            onClick={onPreview}
            className={cn(className, 'cursor-zoom-in')}
            data-testid="support-attachment"
        >
            {content}
        </button>
    ) : (
        <a
            href={href}
            target="_blank"
            rel="noopener"
            className={className}
            data-testid="support-attachment"
        >
            {content}
        </a>
    );
}
