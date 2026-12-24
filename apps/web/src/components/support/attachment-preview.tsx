'use client';

import { useState } from 'react';
import {
    ChevronLeft,
    ChevronRight,
    Download,
    ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useLocale, useT } from '@/i18n/client';
import { formatBytes, isPreviewable } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import { AttachmentChip } from './attachments';

type Attachment = Schemas['SupportAttachment'];

/**
 * Attachments whose pictures open in a preview on the page, with the other
 * pictures one click away; any other file opens as before.
 */
export function PreviewableAttachments({
    files,
    href,
    footer,
}: {
    files: Attachment[];
    href: (id: string) => string;
    /** Actions beside "open in a new tab"; close() ends the preview. */
    footer?: (close: () => void) => React.ReactNode;
}) {
    const t = useT();
    const locale = useLocale();
    const [shown, setShown] = useState<number | null>(null);
    const pictures = files.filter((f) => isPreviewable(f.content_type));
    const current = shown === null ? undefined : pictures[shown];
    const close = () => setShown(null);
    const step = (by: number) =>
        setShown((i) =>
            i === null ? i : (i + by + pictures.length) % pictures.length,
        );
    return (
        <>
            <div className="flex flex-wrap gap-2">
                {files.map((f) => (
                    <AttachmentChip
                        key={f.id}
                        a={f}
                        href={href(f.id)}
                        onPreview={
                            isPreviewable(f.content_type)
                                ? () => setShown(pictures.indexOf(f))
                                : undefined
                        }
                    />
                ))}
            </div>
            <Dialog open={!!current} onOpenChange={(o) => !o && close()}>
                {current && (
                    <DialogContent
                        className="max-h-[94dvh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-4xl"
                        data-testid="attachment-preview"
                        onKeyDown={(e) => {
                            if (pictures.length < 2) return;
                            if (e.key === 'ArrowRight') step(1);
                            if (e.key === 'ArrowLeft') step(-1);
                        }}
                    >
                        <DialogHeader className="min-w-0 pr-8">
                            <DialogTitle className="truncate leading-normal">
                                {current.filename}
                            </DialogTitle>
                            <DialogDescription>
                                {formatBytes(current.size_bytes, locale)}
                                {pictures.length > 1 &&
                                    ` · ${(shown ?? 0) + 1} / ${pictures.length}`}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="relative flex min-h-40 items-center justify-center overflow-hidden rounded-lg bg-muted">
                            {/* Same-origin BFF download of an uploaded image. */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={href(current.id)}
                                alt={current.filename}
                                className="max-h-[68dvh] max-w-full object-contain"
                            />
                            {pictures.length > 1 && (
                                <>
                                    <Button
                                        size="icon"
                                        variant="outline"
                                        className="absolute left-2"
                                        aria-label={t(
                                            'support.preview.previous',
                                        )}
                                        onClick={() => step(-1)}
                                    >
                                        <ChevronLeft />
                                    </Button>
                                    <Button
                                        size="icon"
                                        variant="outline"
                                        className="absolute right-2"
                                        aria-label={t('support.preview.next')}
                                        onClick={() => step(1)}
                                    >
                                        <ChevronRight />
                                    </Button>
                                </>
                            )}
                        </div>
                        <DialogFooter>
                            <Button variant="outline" asChild>
                                <a
                                    href={href(current.id)}
                                    download={current.filename}
                                >
                                    <Download />
                                    {t('support.preview.download')}
                                </a>
                            </Button>
                            <Button variant="outline" asChild>
                                <a
                                    href={href(current.id)}
                                    target="_blank"
                                    rel="noopener"
                                >
                                    <ExternalLink />
                                    {t('support.preview.newTab')}
                                </a>
                            </Button>
                            {footer?.(close)}
                        </DialogFooter>
                    </DialogContent>
                )}
            </Dialog>
        </>
    );
}
