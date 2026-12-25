'use client';

import { useEffect, useId, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUnsaved } from '@/components/unsaved-guard';
import { useT } from '@/i18n/client';
import { cn } from '@/lib/utils';

const NO_ENTER = new Set(['checkbox', 'radio', 'button', 'file']);

/** A settings card with a save bar that appears when something changed. */
export function Section({
    id,
    title,
    description,
    children,
    dirty,
    saving,
    onSave,
    onReset,
    readOnly,
    className,
}: {
    /** Links open the page at this section (/settings#id). */
    id?: string;
    title: React.ReactNode;
    description?: React.ReactNode;
    children: React.ReactNode;
    dirty?: boolean;
    saving?: boolean;
    onSave?: () => void;
    onReset?: () => void;
    readOnly?: boolean;
    className?: string;
}) {
    const t = useT();
    const titleId = useId();
    const heading = useRef<HTMLHeadingElement>(null);
    // Saving disables the button that had the focus: keep the keyboard in
    // this section instead of sending it back to the top of the page.
    const wasSaving = useRef(false);
    useEffect(() => {
        if (wasSaving.current && !saving) {
            const at = document.activeElement;
            if (!at || at === document.body)
                heading.current?.focus({ preventScroll: true });
        }
        wasSaving.current = !!saving;
    }, [saving]);
    useUnsaved(!!dirty && !readOnly && !!onSave);
    return (
        <section
            id={id}
            className={cn(
                'scroll-mt-20 rounded-2xl border bg-card shadow-xs outline-none',
                className,
            )}
        >
            <header className="rounded-t-2xl border-b bg-muted/30 px-5 py-4">
                <h2
                    id={titleId}
                    ref={heading}
                    tabIndex={-1}
                    className="font-semibold tracking-tight outline-none"
                >
                    {title}
                </h2>
                {description && (
                    <p className="mt-1 text-sm text-muted-foreground">
                        {description}
                    </p>
                )}
            </header>
            <div
                className="space-y-6 px-5 py-5"
                onKeyDown={(e) => {
                    // Enter in a text field saves, as in every other form.
                    // Fields that use Enter themselves prevent the default.
                    if (
                        e.key === 'Enter' &&
                        !e.defaultPrevented &&
                        !e.nativeEvent.isComposing &&
                        e.target instanceof HTMLInputElement &&
                        !e.target.form &&
                        !NO_ENTER.has(e.target.type) &&
                        onSave &&
                        dirty &&
                        !saving &&
                        !readOnly
                    ) {
                        e.preventDefault();
                        onSave();
                    }
                }}
            >
                {children}
            </div>
            {onSave && !readOnly && (
                <footer
                    data-bottom-bar={dirty || undefined}
                    className={cn(
                        'flex items-center justify-end gap-2 rounded-b-2xl border-t px-5 py-3 transition-colors',
                        dirty
                            ? 'sticky bottom-0 z-10 bg-card/95 shadow-[0_-8px_16px_-12px_rgb(0_0_0/0.25)] backdrop-blur supports-[backdrop-filter]:bg-accent/60'
                            : 'bg-transparent',
                    )}
                >
                    {dirty && (
                        <span className="mr-auto text-xs text-muted-foreground">
                            {t('common.unsaved')}
                        </span>
                    )}
                    {onReset && dirty && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={onReset}
                            disabled={saving}
                        >
                            {t('common.discard')}
                        </Button>
                    )}
                    <Button
                        type="button"
                        size="sm"
                        aria-describedby={titleId}
                        onClick={onSave}
                        disabled={!dirty || saving}
                    >
                        {saving && <Loader2 className="animate-spin" />}
                        {saving ? t('common.saving') : t('common.save')}
                    </Button>
                </footer>
            )}
        </section>
    );
}

/** A labelled row inside a section. */
export function Row({
    label,
    hint,
    error,
    badge,
    htmlFor,
    children,
}: {
    label: React.ReactNode;
    hint?: React.ReactNode;
    /** What is wrong with the value, said below the field. */
    error?: string;
    badge?: React.ReactNode;
    htmlFor?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={htmlFor} className="text-sm font-medium">
                    {label}
                </label>
                {badge}
            </div>
            {children}
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}
