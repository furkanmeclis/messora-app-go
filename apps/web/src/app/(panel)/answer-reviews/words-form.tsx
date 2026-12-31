'use client';

import { useId, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';

/** A reason in the person's own words, opened by a button. */
export function WordsForm({
    action,
    title,
    hint,
    label,
    onSend,
}: {
    /** The button that opens it. */
    action: string;
    title: string;
    hint: string;
    label: string;
    /** Returns true when it worked. */
    onSend: (text: string) => Promise<boolean>;
}) {
    const t = useT();
    const id = useId();
    const [open, setOpen] = useState(false);
    const [text, setText] = useState('');
    const [busy, start] = useTransition();
    if (!open)
        return (
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                {action}
            </Button>
        );
    return (
        <form
            className="grid w-full gap-2"
            onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                    if (await onSend(text.trim())) setOpen(false);
                });
            }}
        >
            <p className="text-sm font-medium">{title}</p>
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">
                {hint}
            </p>
            <Label htmlFor={id} className="sr-only">
                {label}
            </Label>
            <Textarea
                id={id}
                autoFocus
                rows={3}
                maxLength={1000}
                value={text}
                placeholder={label}
                aria-describedby={`${id}-hint`}
                onChange={(e) => setText(e.target.value)}
            />
            <div className="flex gap-2">
                <Button
                    type="submit"
                    size="sm"
                    disabled={busy || text.trim() === ''}
                >
                    {t('answerReviews.objection.send')}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpen(false)}
                >
                    {t('common.cancel')}
                </Button>
            </div>
        </form>
    );
}
