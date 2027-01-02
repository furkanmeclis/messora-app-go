'use client';

import { useContext, useId, useRef, useState } from 'react';
import { Check, CircleHelp } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useModKey } from '@/hooks/use-mod-key';
import { useT } from '@/i18n/client';
import { colorAt } from '@/lib/assistant-look';
import {
    canAnswer,
    toggle,
    type AssistantQuestion,
} from '@/lib/assistant-view';
import { cn } from '@/lib/utils';
import { KeyHint } from './approval-card';
import { ChatContext, useDecideKeys } from './chat-context';
import { LookTile, TINT, tintOf } from './look-tile';

type Option = AssistantQuestion['options'][number];

/** The choice's icon in its colour; its number when it has no icon. */
function OptionTile({ option, n }: { option: Option; n: number }) {
    return option.icon ? (
        <LookTile
            icon={option.icon}
            color={colorAt(n)}
            className="size-9 rounded-xl"
        />
    ) : (
        <span
            aria-hidden
            style={tintOf(colorAt(n))}
            className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold',
                TINT,
            )}
        >
            {n + 1}
        </span>
    );
}

function OptionText({ option }: { option: Option }) {
    return (
        <span className="min-w-0 flex-1 text-left">
            <span className="block font-medium break-words">
                {option.label}
            </span>
            {option.description && (
                <span className="block text-xs font-normal break-words text-muted-foreground">
                    {option.description}
                </span>
            )}
        </span>
    );
}

const CARD =
    'flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm whitespace-normal outline-none transition-colors hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/50';

/**
 * A question with choices: one of a few, any number, or buttons. The answer
 * becomes the member's message; it never approves an action. An answered or
 * closed question is one line.
 */
export function QuestionPart({
    id: questionId,
    question: q,
    disabled,
    onAnswer,
}: {
    id: string;
    question: AssistantQuestion;
    disabled: boolean;
    onAnswer: (optionIds: string[], other: string) => void;
}) {
    const t = useT();
    const mod = useModKey();
    const id = useId();
    const form = useRef<HTMLFormElement>(null);
    const { waiting } = useContext(ChatContext);
    const [picked, setPicked] = useState<string[]>([]);
    const [other, setOther] = useState('');
    const many = q.kind === 'multiple';
    const sends = q.kind !== 'buttons' || q.allow_other;
    const ready = !disabled && canAnswer(q, picked, other);
    const keys = q.state === 'open' && waiting === questionId && sends;
    const submit = () => {
        if (ready) onAnswer(picked, other.trim());
    };
    useDecideKeys(form, keys, { yes: submit });

    if (q.state !== 'open') {
        const chosen = q.options.filter((o) => q.selected.includes(o.id));
        const words = [...chosen.map((o) => o.label), q.other]
            .filter(Boolean)
            .join(', ');
        const only = chosen.length === 1 && !q.other ? chosen[0] : undefined;
        return (
            <div
                className="my-2 flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 text-sm"
                data-testid="assistant-question"
                data-state={q.state}
            >
                {only ? (
                    <OptionTile option={only} n={q.options.indexOf(only)} />
                ) : (
                    <CircleHelp
                        aria-hidden
                        className="size-5 shrink-0 text-muted-foreground"
                    />
                )}
                <div className="min-w-0 flex-1">
                    <p className="text-xs break-words text-muted-foreground">
                        {q.text}
                    </p>
                    <p className="font-medium break-words">
                        {words || t('assistant.question.closed')}
                    </p>
                </div>
                {q.state === 'answered' && (
                    <>
                        <Check
                            aria-hidden
                            className="size-4 shrink-0 text-success"
                        />
                        <span className="sr-only">
                            {t('assistant.question.answered')}
                        </span>
                    </>
                )}
            </div>
        );
    }

    const pick = (o: string) => {
        setPicked(toggle(q, picked, o));
        if (!many) setOther('');
    };
    return (
        <form
            ref={form}
            className="my-2 grid gap-3 rounded-2xl border bg-card p-4 text-sm shadow-xs"
            aria-labelledby={id}
            data-testid="assistant-question"
            data-state="open"
            data-kind={q.kind}
            onSubmit={(e) => {
                e.preventDefault();
                submit();
            }}
        >
            <div>
                <p id={id} className="font-semibold break-words">
                    {q.text}
                </p>
                {many && (
                    <p className="text-xs text-muted-foreground">
                        {t('assistant.question.many')}
                    </p>
                )}
            </div>
            {q.kind === 'buttons' ? (
                <div
                    role="group"
                    aria-labelledby={id}
                    className="@container grid"
                >
                    <div className="grid gap-2 @sm:grid-cols-2">
                        {q.options.map((o, n) => (
                            <Button
                                key={o.id}
                                type="button"
                                variant="outline"
                                disabled={disabled}
                                className={cn(CARD, 'h-auto justify-start')}
                                onClick={() => onAnswer([o.id], '')}
                            >
                                <OptionTile option={o} n={n} />
                                <OptionText option={o} />
                            </Button>
                        ))}
                    </div>
                </div>
            ) : many ? (
                <div role="group" aria-labelledby={id} className="grid gap-2">
                    {q.options.map((o, n) => (
                        <label
                            key={o.id}
                            className={cn(
                                CARD,
                                'has-data-checked:border-primary has-data-checked:bg-primary/5',
                            )}
                        >
                            <OptionTile option={o} n={n} />
                            <OptionText option={o} />
                            <Checkbox
                                checked={picked.includes(o.id)}
                                disabled={disabled}
                                onCheckedChange={() => pick(o.id)}
                            />
                        </label>
                    ))}
                </div>
            ) : (
                <RadioGroup.Root
                    aria-labelledby={id}
                    value={picked[0] ?? ''}
                    disabled={disabled}
                    onValueChange={pick}
                    className="grid gap-2"
                >
                    {q.options.map((o, n) => (
                        <RadioGroup.Item
                            key={o.id}
                            value={o.id}
                            className={cn(
                                CARD,
                                'disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary data-[state=checked]:bg-primary/5',
                            )}
                        >
                            <OptionTile option={o} n={n} />
                            <OptionText option={o} />
                            <span
                                aria-hidden
                                className="flex size-4 shrink-0 items-center justify-center rounded-full border border-input"
                            >
                                <RadioGroup.Indicator className="size-4 rounded-full border-[5px] border-primary bg-background" />
                            </span>
                        </RadioGroup.Item>
                    ))}
                </RadioGroup.Root>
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
            {sends && (
                <Button
                    type="submit"
                    size="sm"
                    className="w-fit pointer-coarse:min-h-11"
                    disabled={!ready}
                    aria-keyshortcuts={
                        keys ? 'Meta+Enter Control+Enter' : undefined
                    }
                    data-testid="assistant-question-send"
                >
                    <Check /> {t('assistant.question.send')}
                    {keys && <KeyHint>{mod('⏎')}</KeyHint>}
                </Button>
            )}
        </form>
    );
}
