'use client';

import type { ReactNode } from 'react';
import { FileQuestionMark, LayoutTemplate } from 'lucide-react';
import { TemplateMessage } from '@/components/whatsapp-preview';
import { useT } from '@/i18n/client';
import { templateView, type TemplateSnapshot } from '@/lib/template-snapshot';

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
    const v = templateView(
        snapshot,
        (id) => `/bff/media/${conversationId}/${id}`,
        (id) => `/bff/library/${id}?conversation=${conversationId}`,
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
