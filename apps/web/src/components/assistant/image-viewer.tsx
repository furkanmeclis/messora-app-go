'use client';

import { ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { useT } from '@/i18n/client';

export type ViewedImage = {
    key: string;
    name: string;
    src: string;
    /** "JPG · 820 KB" */
    detail: string;
};

/** The pictures beside the message, large: arrows go on, one can be taken out. */
export function ImageViewer({
    images,
    current,
    onShow,
    onRemove,
}: {
    images: ViewedImage[];
    /** The key of the picture that shows; null: closed. */
    current: string | null;
    onShow: (key: string | null) => void;
    onRemove: (key: string) => void;
}) {
    const t = useT();
    const at = images.findIndex((x) => x.key === current);
    const image = images[at];
    const go = (step: number) => {
        const next = images[(at + step + images.length) % images.length];
        if (next) onShow(next.key);
    };
    const several = images.length > 1;
    return (
        <Dialog open={!!image} onOpenChange={(o) => !o && onShow(null)}>
            {image && (
                <DialogContent
                    showCloseButton={false}
                    className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
                    data-testid="assistant-image-viewer"
                    onKeyDown={(e) => {
                        if (!several) return;
                        if (e.key === 'ArrowLeft') go(-1);
                        else if (e.key === 'ArrowRight') go(1);
                    }}
                >
                    <header className="flex shrink-0 items-center gap-2 border-b py-2.5 pr-2.5 pl-4">
                        <div className="min-w-0 flex-1">
                            <DialogTitle className="truncate text-sm">
                                {image.name}
                            </DialogTitle>
                            <DialogDescription
                                className="text-xs"
                                aria-live="polite"
                            >
                                {image.detail}
                                {several && ` · ${at + 1} / ${images.length}`}
                            </DialogDescription>
                        </div>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                const next =
                                    images[at + 1] ?? images[at - 1] ?? null;
                                onRemove(image.key);
                                onShow(next?.key ?? null);
                            }}
                        >
                            <Trash2 /> {t('assistant.viewer.remove')}
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('assistant.close')}
                            onClick={() => onShow(null)}
                        >
                            <X />
                        </Button>
                    </header>
                    <div className="relative flex min-h-60 flex-1 items-center justify-center overflow-hidden bg-muted">
                        {/* A local object URL of the chosen file. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={image.src}
                            alt={image.name}
                            className="max-h-[calc(100dvh-7rem)] max-w-full object-contain"
                        />
                        {several && (
                            <>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="absolute top-1/2 left-3 -translate-y-1/2 bg-background"
                                    aria-label={t('assistant.viewer.previous')}
                                    onClick={() => go(-1)}
                                >
                                    <ChevronLeft />
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="absolute top-1/2 right-3 -translate-y-1/2 bg-background"
                                    aria-label={t('assistant.viewer.next')}
                                    onClick={() => go(1)}
                                >
                                    <ChevronRight />
                                </Button>
                            </>
                        )}
                    </div>
                </DialogContent>
            )}
        </Dialog>
    );
}
