'use client';

import dynamic from 'next/dynamic';
import { useT } from '@/i18n/client';
import type { RichTextEditorProps } from './rich-text-editor';

export type { RichTextEditorProps };

const load = () => import('./rich-text-editor');

/** Starts loading the editor early (e.g. when a composer is about to open). */
export function preloadRichTextEditor() {
    void load();
}

function Loading() {
    const t = useT();
    return (
        <div
            role="status"
            aria-live="polite"
            className="flex min-h-[inherit] w-full animate-pulse rounded-lg border border-input bg-muted/40 px-2.5 py-2 text-sm text-muted-foreground dark:bg-input/30"
        >
            {t('editor.loading')}
        </div>
    );
}

const Lazy = dynamic(load, { ssr: false, loading: Loading });

/**
 * The panel's rich-text (Markdown) editor, loaded on demand so pages that
 * do not show it do not carry it. Value in and out is Markdown; render it
 * with `<Markdown>` from `@/components/support/markdown`.
 */
export function RichTextEditor(props: RichTextEditorProps) {
    const h = props.minHeight ?? (props.variant === 'compact' ? 72 : 144);
    return (
        <div style={{ minHeight: h }} className="grid">
            <Lazy {...props} />
        </div>
    );
}
