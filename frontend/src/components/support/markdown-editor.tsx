'use client';

import { useState } from 'react';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { Markdown } from './markdown';

/** A textarea with a Markdown preview. */
export function MarkdownEditor({
    id,
    value,
    onChange,
    placeholder,
    rows = 5,
    maxLength = 20000,
    testId,
}: {
    id?: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    rows?: number;
    maxLength?: number;
    testId?: string;
}) {
    const t = useT();
    const [mode, setMode] = useState<'write' | 'preview'>('write');
    return (
        <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Segmented
                    value={mode}
                    onValueChange={setMode}
                    options={[
                        { value: 'write', label: t('support.form.write') },
                        { value: 'preview', label: t('support.form.preview') },
                    ]}
                />
                <span className="text-xs text-muted-foreground">
                    {t('support.form.markdown')}
                </span>
            </div>
            {mode === 'write' ? (
                <Textarea
                    id={id}
                    value={value}
                    rows={rows}
                    maxLength={maxLength}
                    placeholder={placeholder}
                    onChange={(e) => onChange(e.target.value)}
                    data-testid={testId}
                />
            ) : (
                <div className="min-h-24 rounded-md border bg-background p-3">
                    {value.trim() ? (
                        <Markdown text={value} />
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            {t('support.form.nothing')}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
