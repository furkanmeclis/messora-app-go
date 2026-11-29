'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { TLinkElement, TRange } from 'platejs';
import {
    useEditorRef,
    useEditorSelector,
    useMarkToolbarButton,
    useMarkToolbarButtonState,
} from 'platejs/react';
import { unwrapLink, upsertLink } from '@platejs/link';
import {
    Bold,
    Check,
    Code,
    Italic,
    Link2,
    Link2Off,
    Strikethrough,
    type LucideIcon,
} from 'lucide-react';
import { cn } from 'cn';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { safeHref } from '@/lib/markdown';

const MARKS: {
    type: string;
    label: MessageKey;
    icon: LucideIcon;
    kbd: string;
}[] = [
    { type: 'bold', label: 'editor.toolbar.bold', icon: Bold, kbd: 'B' },
    {
        type: 'italic',
        label: 'editor.toolbar.italic',
        icon: Italic,
        kbd: 'I',
    },
    {
        type: 'strikethrough',
        label: 'editor.toolbar.strikethrough',
        icon: Strikethrough,
        kbd: '⇧X',
    },
    { type: 'code', label: 'editor.toolbar.code', icon: Code, kbd: 'E' },
];

const btn =
    'flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:bg-accent aria-pressed:text-accent-foreground';

function MarkButton({ type, label, icon: Icon, kbd }: (typeof MARKS)[number]) {
    const t = useT();
    const state = useMarkToolbarButtonState({ nodeType: type });
    const { props } = useMarkToolbarButton(state);
    return (
        <button
            type="button"
            data-toolbar-item
            aria-label={t(label)}
            aria-pressed={props.pressed}
            title={`${t(label)} (⌘/Ctrl+${kbd})`}
            onMouseDown={props.onMouseDown}
            onClick={props.onClick}
            className={btn}
        >
            <Icon className="size-4" />
        </button>
    );
}

/**
 * The formatting toolbar over a text selection: bold, italic,
 * strikethrough, inline code and link. A role="toolbar" with roving
 * focus (arrow keys); Alt+F10 in the editor moves focus here, Escape
 * returns to the text.
 */
export function FloatingToolbar({
    container,
    visible,
    linkMode,
    onLinkMode,
    onClose,
}: {
    container: React.RefObject<HTMLDivElement | null>;
    visible: boolean;
    linkMode: boolean;
    onLinkMode: (on: boolean) => void;
    onClose: () => void;
}) {
    const t = useT();
    const editor = useEditorRef();
    const selection = useEditorSelector((e) => e.selection, []);
    const ref = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
    const saved = useRef<TRange | null>(null);

    // The selection to link, kept while focus is in the address field.
    useLayoutEffect(() => {
        if (linkMode) saved.current = editor.selection;
    }, [linkMode, editor]);

    useLayoutEffect(() => {
        if (!visible) return;
        const box = container.current?.getBoundingClientRect();
        if (!box || !selection) return;
        let rect: DOMRect | undefined;
        try {
            rect = editor.api.toDOMRange(selection)?.getBoundingClientRect();
        } catch {
            rect = undefined;
        }
        if (!rect) return;
        const w = ref.current?.offsetWidth ?? 200;
        const h = ref.current?.offsetHeight ?? 36;
        const left = Math.min(
            Math.max(0, rect.left - box.left + rect.width / 2 - w / 2),
            Math.max(0, box.width - w),
        );
        const above = rect.top - box.top - h - 8;
        setPos({ left, top: above < -h ? rect.bottom - box.top + 8 : above });
    }, [visible, selection, editor, container, linkMode]);

    if (!visible) return null;

    const link = editor.api.above<TLinkElement>({ match: { type: 'a' } });

    const roving = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
            editor.tf.focus();
            return;
        }
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if ((e.target as HTMLElement).tagName === 'INPUT') return;
        const items = [
            ...(ref.current?.querySelectorAll<HTMLElement>(
                '[data-toolbar-item]',
            ) ?? []),
        ];
        const i = items.indexOf(document.activeElement as HTMLElement);
        const next =
            items[
                (i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) %
                    items.length
            ];
        e.preventDefault();
        next?.focus();
    };

    return (
        <div
            ref={ref}
            role="toolbar"
            aria-label={t('editor.toolbar.label')}
            data-editor-toolbar
            onKeyDown={roving}
            style={pos ?? { visibility: 'hidden' }}
            className="absolute z-40 flex items-center gap-0.5 rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg shadow-black/5"
        >
            {linkMode ? (
                <LinkForm
                    initial={link?.[0].url ?? ''}
                    onSubmit={(url) => {
                        if (saved.current) editor.tf.select(saved.current);
                        upsertLink(editor, { url });
                        onLinkMode(false);
                        editor.tf.focus();
                    }}
                    onCancel={() => {
                        onLinkMode(false);
                        editor.tf.focus();
                    }}
                />
            ) : (
                <>
                    {MARKS.map((m) => (
                        <MarkButton key={m.type} {...m} />
                    ))}
                    <span className="mx-0.5 h-5 w-px bg-border" aria-hidden />
                    <button
                        type="button"
                        data-toolbar-item
                        aria-label={t('editor.toolbar.link')}
                        aria-pressed={!!link}
                        title={`${t('editor.toolbar.link')} (⌘/Ctrl+K)`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onLinkMode(true)}
                        className={btn}
                    >
                        <Link2 className="size-4" />
                    </button>
                    {link && (
                        <button
                            type="button"
                            data-toolbar-item
                            aria-label={t('editor.link.remove')}
                            title={t('editor.link.remove')}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                                unwrapLink(editor);
                                editor.tf.focus();
                            }}
                            className={btn}
                        >
                            <Link2Off className="size-4" />
                        </button>
                    )}
                </>
            )}
        </div>
    );
}

function LinkForm({
    initial,
    onSubmit,
    onCancel,
}: {
    initial: string;
    onSubmit: (url: string) => void;
    onCancel: () => void;
}) {
    const t = useT();
    const [url, setUrl] = useState(initial);
    const [error, setError] = useState(false);
    const submit = () => {
        const v = url.trim();
        const withScheme =
            v && !/^[a-z][a-z0-9+.-]*:/i.test(v)
                ? v.includes('@') && !v.includes('/')
                    ? `mailto:${v}`
                    : `https://${v}`
                : v;
        const href = safeHref(withScheme);
        if (!href) {
            setError(true);
            return;
        }
        onSubmit(href);
    };
    return (
        <div className="grid gap-1 p-0.5">
            <div className="flex items-center gap-1">
                <input
                    autoFocus
                    data-toolbar-item
                    value={url}
                    aria-label={t('editor.link.url')}
                    aria-invalid={error || undefined}
                    placeholder={t('editor.link.placeholder')}
                    onChange={(e) => {
                        setUrl(e.target.value);
                        setError(false);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            submit();
                        } else if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            onCancel();
                        }
                    }}
                    className="h-7 w-56 rounded-md border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 aria-invalid:border-destructive"
                />
                <button
                    type="button"
                    data-toolbar-item
                    aria-label={t('editor.link.apply')}
                    title={t('editor.link.apply')}
                    onClick={submit}
                    className={btn}
                >
                    <Check className="size-4" />
                </button>
            </div>
            {error && (
                <p role="alert" className={cn('px-1 text-xs text-destructive')}>
                    {t('editor.link.invalid')}
                </p>
            )}
        </div>
    );
}
