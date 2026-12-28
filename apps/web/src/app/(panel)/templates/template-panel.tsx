'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { Maximize2, X } from 'lucide-react';
import { Highlight } from '@/components/highlight';
import { SidePanel, useOnlySidePanel } from '@/components/side-panel';
import { Button } from '@/components/ui/button';
import { useBeside } from '@/hooks/use-dock';
import { useT } from '@/i18n/client';
import type { Template } from '@/lib/types';
import { TemplateDetail } from './template-detail';

/**
 * A template's details beside the list, which stays in use: choosing
 * another template swaps the content. Escape closes the panel and the
 * focus goes back to the template it was opened from.
 */
export function TemplatePanel({
    template,
    onClose,
    ...detail
}: Omit<
    Parameters<typeof TemplateDetail>[0],
    'template' | 'wide' | 'onDeleted'
> & {
    template: Template | null;
    onClose: () => void;
}) {
    const t = useT();
    const beside = useBeside();
    const open = !!template;
    const id = template?.id;
    useOnlySidePanel('template', open, onClose);
    const close = useRef(onClose);
    useEffect(() => {
        close.current = onClose;
    });
    const top = useRef<HTMLDivElement>(null);
    const scroller = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!id || !beside) return;
        top.current?.focus({ preventScroll: true });
        scroller.current?.scrollTo({ top: 0 });
        // The list gets narrower and its cards move: keep this one in view.
        const timer = setTimeout(
            () =>
                document
                    .querySelector('[data-testid="template"][aria-current]')
                    ?.scrollIntoView({ block: 'nearest' }),
            100,
        );
        return () => clearTimeout(timer);
    }, [id, beside]);
    useEffect(() => {
        if (!open || !beside) return;
        const onKey = (e: KeyboardEvent) => {
            // A menu, dialog or calendar on top takes its own Escape.
            if (
                e.key !== 'Escape' ||
                e.defaultPrevented ||
                document.querySelector(
                    '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]',
                )
            )
                return;
            close.current();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, beside]);
    return (
        <SidePanel
            dock="sheet"
            beside={beside}
            open={open}
            onClose={onClose}
            title={template?.name ?? t('templates.list.details')}
            testId="template-panel"
        >
            {template && (
                <>
                    <div
                        ref={top}
                        tabIndex={-1}
                        className="flex h-14 shrink-0 items-center gap-1 border-b px-4 outline-none"
                    >
                        <h2 className="min-w-0 flex-1 truncate font-mono text-sm font-medium">
                            <Highlight
                                text={template.name}
                                words={detail.words}
                            />
                        </h2>
                        <Button
                            asChild
                            variant="ghost"
                            size="icon"
                            title={t('templates.detail.fullPage')}
                        >
                            <Link
                                href={`/templates/${template.id}`}
                                aria-label={t('templates.detail.fullPage')}
                            >
                                <Maximize2 />
                            </Link>
                        </Button>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('common.close')}
                            onClick={onClose}
                            data-testid="template-panel-close"
                        >
                            <X />
                        </Button>
                    </div>
                    <div
                        ref={scroller}
                        className="min-h-0 flex-1 overflow-y-auto p-4"
                    >
                        <TemplateDetail
                            key={template.id}
                            template={template}
                            {...detail}
                            onDeleted={onClose}
                        />
                    </div>
                </>
            )}
        </SidePanel>
    );
}
