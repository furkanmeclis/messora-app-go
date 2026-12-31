'use client';

import { useId, useState } from 'react';
import { Check, CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { useT } from '@/i18n/client';
import {
    canAnswer,
    toggle,
    type AssistantQuestion,
} from '@/lib/assistant-view';
import { cn } from '@/lib/utils';

/**
 * A question with choices: one of a few, any number, or buttons. The answer
 * becomes the member's message; it never approves an action. An answered or
 * closed question only shows what was chosen.
 */
export function QuestionPart({
    question: q,
    disabled,
    onAnswer,
}: {
    question: AssistantQuestion;
    disabled: boolean;
    onAnswer: (optionIds: string[], other: string) => void;
}) {
    const t = useT();
    const id = useId();
    const [picked, setPicked] = useState<string[]>([]);
    const [other, setOther] = useState('');
    if (q.state !== 'open')
        return (
            <div
                className="my-2 rounded-xl border bg-card p-3 text-sm"
                data-testid="assistant-question"
                data-state={q.state}
            >
                <p className="font-medium break-words">{q.text}</p>
                <ul className="mt-2 grid gap-1">
                    {q.options.map((o) => {
                        const on = q.selected.includes(o.id);
                        return (
                            <li
                                key={o.id}
                                className={cn(
                                    'flex items-center gap-2 break-words',
                                    !on && 'text-muted-foreground',
                                    on && 'font-medium',
                                )}
                            >
                                <Check
                                    aria-hidden
                                    className={cn(
                                        'size-3.5 shrink-0 text-primary',
                                        !on && 'invisible',
                                    )}
                                />
                                {o.label}
                            </li>
                        );
                    })}
                    {q.other && (
                        <li className="flex items-center gap-2 font-medium break-words">
                            <Check
                                aria-hidden
                                className="size-3.5 shrink-0 text-primary"
                            />
                            {q.other}
                        </li>
                    )}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">
                    {t(`assistant.question.${q.state}`)}
                </p>
            </div>
        );
    const many = q.kind === 'multiple';
    const described = (o: (typeof q.options)[number]) => (
        <span className="min-w-0 flex-1">
            <span className="block font-medium break-words">{o.label}</span>
            {o.description && (
                <span className="block text-xs break-words text-muted-foreground">
                    {o.description}
                </span>
            )}
        </span>
    );
    const pick = (o: string) => {
        setPicked(toggle(q, picked, o));
        if (!many) setOther('');
    };
    return (
        <form
            className="my-2 grid gap-3 rounded-xl border border-primary/40 bg-card p-3 text-sm"
            aria-labelledby={id}
            data-testid="assistant-question"
            data-state="open"
            data-kind={q.kind}
            onSubmit={(e) => {
                e.preventDefault();
                if (!disabled && canAnswer(q, picked, other))
                    onAnswer(picked, other.trim());
            }}
        >
            <div>
                <p id={id} className="flex items-start gap-2 font-medium">
                    <CircleHelp
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-primary"
                    />
                    <span className="min-w-0 break-words">{q.text}</span>
                </p>
                {many && (
                    <p className="mt-0.5 pl-6 text-xs text-muted-foreground">
                        {t('assistant.question.many')}
                    </p>
                )}
            </div>
            {q.kind === 'buttons' ? (
                <div
                    role="group"
                    aria-labelledby={id}
                    className="flex flex-wrap gap-2"
                >
                    {q.options.map((o) => (
                        <Button
                            key={o.id}
                            type="button"
                            variant="outline"
                            disabled={disabled}
                            title={o.description}
                            className="h-auto min-h-9 max-w-full whitespace-normal pointer-coarse:min-h-11"
                            onClick={() => onAnswer([o.id], '')}
                        >
                            {o.label}
                        </Button>
                    ))}
                </div>
            ) : many ? (
                <div role="group" aria-labelledby={id} className="grid gap-2">
                    {q.options.map((o) => (
                        <label
                            key={o.id}
                            className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 hover:border-primary/40 has-data-checked:border-primary has-data-checked:bg-accent/60"
                        >
                            <Checkbox
                                className="mt-0.5"
                                checked={picked.includes(o.id)}
                                disabled={disabled}
                                onCheckedChange={() => pick(o.id)}
                            />
                            {described(o)}
                        </label>
                    ))}
                </div>
            ) : (
                <RadioCards
                    aria-labelledby={id}
                    value={picked[0] ?? ''}
                    disabled={disabled}
                    onValueChange={pick}
                >
                    {q.options.map((o) => (
                        <RadioCard key={o.id} value={o.id}>
                            {described(o)}
                        </RadioCard>
                    ))}
                </RadioCards>
            )}
            {q.allow_other && (
                <Input
                    value={other}
                    maxLength={1000}
                    disabled={disabled}
                    aria-label={t('assistant.question.other')}
                    placeholder={t('assistant.question.other')}
                    data-testid="assistant-question-other"
                    onChange={(e) => {
                        setOther(e.target.value);
                        if (!many && e.target.value) setPicked([]);
                    }}
                />
            )}
            {(q.kind !== 'buttons' || q.allow_other) && (
                <Button
                    type="submit"
                    size="sm"
                    className="w-fit pointer-coarse:min-h-11"
                    disabled={disabled || !canAnswer(q, picked, other)}
                    data-testid="assistant-question-send"
                >
                    {t('assistant.question.send')}
                </Button>
            )}
        </form>
    );
}
