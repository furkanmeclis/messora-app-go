'use client';

import { useId, useState } from 'react';
import { ChevronRight, Plus, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLocale, useT } from '@/i18n/client';
import { groupPhrases, phraseKey, type AutoReplies } from '@/lib/auto-replies';

/** The company's own phrases and the ready ones, by language. */
export function PhraseEditor({
    list,
    ready,
    readOnly,
    onChange,
}: {
    list: string[];
    ready: AutoReplies['default_phrases'];
    readOnly: boolean;
    onChange: (list: string[]) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const id = useId();
    const [text, setText] = useState('');
    const [error, setError] = useState('');
    const { own, groups } = groupPhrases(list, ready);
    const names = new Intl.DisplayNames([locale], { type: 'language' });
    const add = () => {
        const key = phraseKey(text);
        if (key.length < 3) return setError(t('autoReplies.phrases.short'));
        if (list.some((p) => phraseKey(p) === key))
            return setError(t('autoReplies.phrases.exists'));
        onChange([text.trim().replace(/\s+/g, ' '), ...list]);
        setText('');
        setError('');
    };
    const chips = (phrases: string[]) => (
        <ul className="flex flex-wrap gap-1.5">
            {phrases.map((p) => (
                <li
                    key={p}
                    className="inline-flex max-w-full items-center gap-1 rounded-lg border bg-background px-2 py-1 text-xs"
                >
                    <span className="min-w-0 break-words">{p}</span>
                    {!readOnly && (
                        <button
                            type="button"
                            className="shrink-0 rounded-full text-muted-foreground outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:p-1.5"
                            aria-label={t('autoReplies.phrases.remove', {
                                phrase: p,
                            })}
                            onClick={() =>
                                onChange(list.filter((x) => x !== p))
                            }
                        >
                            <X className="size-3" />
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
    return (
        <div className="space-y-3" data-testid="auto-replies-phrases">
            {!readOnly && (
                <div className="space-y-1.5">
                    <label htmlFor={id} className="text-xs font-medium">
                        {t('autoReplies.phrases.add')}
                    </label>
                    <div className="flex gap-2">
                        <Input
                            id={id}
                            value={text}
                            maxLength={120}
                            aria-invalid={!!error || undefined}
                            aria-describedby={`${id}-hint`}
                            onChange={(e) => {
                                setText(e.target.value);
                                setError('');
                            }}
                            onKeyDown={(e) => {
                                if (
                                    e.key !== 'Enter' ||
                                    e.nativeEvent.isComposing
                                )
                                    return;
                                // Not the form's save.
                                e.preventDefault();
                                add();
                            }}
                        />
                        <Button
                            variant="outline"
                            disabled={!text.trim()}
                            onClick={add}
                        >
                            <Plus />
                            {t('autoReplies.phrases.addButton')}
                        </Button>
                    </div>
                    {error && (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    )}
                    <p
                        id={`${id}-hint`}
                        className="text-xs text-muted-foreground"
                    >
                        {t('autoReplies.phrases.hint')}
                    </p>
                </div>
            )}
            {own.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-xs font-medium">
                        {t('autoReplies.phrases.own')}
                    </p>
                    {chips(own)}
                </div>
            )}
            <div className="divide-y rounded-lg border">
                {groups.map((g) => (
                    <details key={g.language} className="group/lang px-3 py-2">
                        <summary className="flex cursor-pointer list-none items-center gap-2 rounded text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                            <ChevronRight
                                className="size-4 shrink-0 text-muted-foreground transition-transform group-open/lang:rotate-90"
                                aria-hidden
                            />
                            <span className="first-letter:uppercase">
                                {names.of(g.language)}
                            </span>
                            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                                {g.missing.length > 0 &&
                                    `${t('autoReplies.phrases.removed', { count: g.missing.length })} · `}
                                {g.phrases.length}
                            </span>
                        </summary>
                        <div className="space-y-2 pt-2 pb-1">
                            {chips(g.phrases)}
                            {g.missing.length > 0 && !readOnly && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() =>
                                        onChange([...list, ...g.missing])
                                    }
                                    data-testid={`auto-replies-restore-${g.language}`}
                                >
                                    <RotateCcw />
                                    {t('autoReplies.phrases.restore')}
                                </Button>
                            )}
                        </div>
                    </details>
                ))}
            </div>
        </div>
    );
}
