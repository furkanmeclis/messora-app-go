'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { FileQuestionMark, LayoutTemplate } from 'lucide-react';
import { TemplateMessage } from '@/components/whatsapp-preview';
import { useT } from '@/i18n/client';
import { useCancelLoads } from './message-media';
import { libraryPreviewSrc, messagePreviewSrc } from '@/lib/media-url';
import { templateView, type TemplateSnapshot } from '@/lib/template-snapshot';

/**
 * Library files this member does not see in the library (somebody's private
 * ones), with a conversation that showed them: they are served through it.
 * Kept for the page's life, so each file keeps one address in every
 * conversation. Only filled in the browser.
 */
const through = new Map<string, string>();

/** The library file an <img> failed to load, if that is what it showed. */
function failedAsset(img: EventTarget): string | undefined {
    if (!(img instanceof HTMLImageElement)) return undefined;
    return /^\/bff\/library\/([0-9a-f-]{36})\?/.exec(
        img.getAttribute('src') ?? '',
    )?.[1];
}

/**
 * A sent template inside the inbox bubble, drawn by the same renderer as
 * the template builder's preview: what the customer received on WhatsApp.
 * chrome is the bubble's own time/ticks line; top the author label.
 */
export function TemplateBubble({
    conversationId,
    snapshot,
    chrome,
    top,
}: {
    conversationId: string;
    snapshot: TemplateSnapshot;
    chrome: ReactNode;
    top?: ReactNode;
}) {
    const t = useT();
    const root = useRef<HTMLDivElement>(null);
    const [, redraw] = useState(0);
    useCancelLoads(root);
    const failed = (img: EventTarget) => {
        const id = failedAsset(img);
        if (!id || through.get(id) === conversationId) return;
        through.set(id, conversationId);
        redraw((n) => n + 1);
    };
    // An error before hydration fires no event: look once.
    useLayoutEffect(() => {
        for (const img of root.current?.querySelectorAll('img') ?? []) {
            if (img.complete && img.naturalWidth === 0) failed(img);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once, after the first draw
    }, []);
    const v = templateView(
        snapshot,
        (id) => messagePreviewSrc(conversationId, id),
        (id) => libraryPreviewSrc(id, through.get(id)),
    );
    const meta = (
        <p
            className="flex items-center gap-1 px-2.5 pt-1.5 text-[11px] opacity-70"
            data-testid="template-meta"
        >
            <LayoutTemplate className="size-3 shrink-0" />
            <span className="truncate">
                {t('inbox.template.meta', {
                    name: v.name,
                    language: v.language || '—',
                })}
            </span>
        </p>
    );
    if (v.missing) {
        return (
            <div data-testid="template-message" data-template-missing="true">
                {top && <div className="px-2.5 pt-1.5">{top}</div>}
                {meta}
                <div className="m-1.5 flex items-center gap-2 rounded-md bg-black/5 p-2.5 text-sm dark:bg-white/10">
                    <FileQuestionMark className="size-5 shrink-0 opacity-70" />
                    <span className="italic opacity-80">
                        {t('inbox.template.notFound')}
                    </span>
                </div>
                <div className="px-2.5 pb-1">{chrome}</div>
            </div>
        );
    }
    return (
        <div
            ref={root}
            onErrorCapture={(e) => failed(e.target)}
            data-testid="template-message"
            data-template-source={snapshot.source}
        >
            <TemplateMessage
                interactive
                content={{
                    parsed: v.parsed,
                    header: v.header,
                    body: v.body,
                    cards: v.cards,
                    mediaSrc: v.mediaSrc,
                    mediaName: v.mediaName,
                    cardMedia: v.cardMedia,
                    category: v.category,
                    location: v.location,
                    otp: v.otp,
                    coupon: v.coupon,
                    expiresAt: v.expiresAt,
                }}
                top={
                    <>
                        {top && <div className="px-2.5 pt-1.5">{top}</div>}
                        {meta}
                    </>
                }
                chrome={
                    <>
                        {(v.reconstructed || v.missingParams) && (
                            <p
                                className="text-[11px] italic opacity-70"
                                data-testid="template-reconstructed"
                            >
                                {v.missingParams
                                    ? t('inbox.template.unknownParams')
                                    : t('inbox.template.reconstructed')}
                            </p>
                        )}
                        {chrome}
                    </>
                }
            />
        </div>
    );
}
