'use client';

import { useId, useState, type ReactNode } from 'react';
import { Ban, Check, ChevronRight, TriangleAlert } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { AssistantPart } from '@/lib/assistant';
import { stepProblem, toolTitle } from '@/lib/assistant-facts';
import { stepsSummary, type StepGroup } from '@/lib/assistant-steps';
import { cn } from '@/lib/utils';

const ICONS: Record<string, ReactNode> = {
    running: <Spinner className="size-3.5 text-primary" />,
    done: <Check className="size-3.5 text-success" />,
    error: <TriangleAlert className="size-3.5 text-destructive" />,
    denied: <Ban className="size-3.5 text-muted-foreground" />,
    cancelled: <Ban className="size-3.5 text-muted-foreground" />,
};

/** One step: what it did and how it went. */
export function Step({
    part,
    className,
}: {
    part: AssistantPart;
    className?: string;
}) {
    const t = useT();
    const state = part.state ?? 'running';
    const count = part.summary?.count;
    const detail =
        state === 'error'
            ? stepProblem(t, part.summary?.code)
            : state === 'done' && count !== undefined
              ? t('assistant.tool.items', { count })
              : state === 'denied' || state === 'cancelled'
                ? t(`assistant.tool.${state}`)
                : null;
    return (
        <div
            data-testid="assistant-tool"
            data-tool={part.name}
            data-state={state}
            className={cn('flex gap-2 text-sm', className)}
        >
            <span aria-hidden className="flex h-5 shrink-0 items-center">
                {ICONS[state]}
            </span>
            <span className="min-w-0 break-words">
                {toolTitle(t, part)}
                {/* The icon says it to those who see it. */}
                {!detail && (
                    <span className="sr-only">
                        {` · ${t(`assistant.tool.${state}` as MessageKey)}`}
                    </span>
                )}
                {detail && (
                    <span
                        className={cn(
                            'block text-xs',
                            state === 'error'
                                ? 'text-destructive'
                                : 'text-muted-foreground',
                        )}
                    >
                        {detail}
                    </span>
                )}
            </span>
        </div>
    );
}

/**
 * The steps of an answer: open while Ora works, one line once it is done,
 * and open again when something went wrong. What the member chose stays.
 */
export function Steps({ group }: { group: StepGroup }) {
    const t = useT();
    const id = useId();
    const locale = useLocale();
    const [chosen, setChosen] = useState<boolean | null>(null);
    const { steps, live } = group;
    const { total, failed, skipped, seconds } = stepsSummary(steps);
    const open = chosen ?? (live || failed > 0);
    const now = steps.findLast((s) => s.state === 'running');
    const title = live
        ? now
            ? t('assistant.steps.running', { step: toolTitle(t, now) })
            : t('assistant.thinking')
        : failed > 0
          ? t('assistant.steps.failed', { count: failed, total })
          : skipped === total
            ? t('assistant.steps.skipped', { count: skipped })
            : t('assistant.steps.looked', { count: total - skipped });
    return (
        <div
            className="my-1.5"
            data-testid="assistant-steps"
            data-state={live ? 'running' : failed > 0 ? 'error' : 'done'}
        >
            <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setChosen(!open)}
                className="flex max-w-full items-center gap-2 rounded-md py-0.5 text-left text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
                <span aria-hidden className="flex shrink-0">
                    {live ? (
                        ICONS.running
                    ) : failed > 0 ? (
                        ICONS.error
                    ) : skipped === total ? (
                        ICONS.denied
                    ) : (
                        <Check className="size-4 text-success" />
                    )}
                </span>
                <span className="min-w-0 truncate font-medium">{title}</span>
                {!live && seconds !== null && (
                    <span className="shrink-0 text-xs">
                        {new Intl.NumberFormat(locale, {
                            style: 'unit',
                            unit: 'second',
                            unitDisplay: 'short',
                        }).format(seconds)}
                    </span>
                )}
                <ChevronRight
                    aria-hidden
                    className={cn(
                        'size-3.5 shrink-0 transition-transform motion-reduce:transition-none',
                        open && 'rotate-90',
                    )}
                />
            </button>
            {open && (
                <ol
                    id={id}
                    className="mt-1.5 ml-[7px] grid gap-2 border-l pl-4"
                >
                    {steps.map((s, i) => (
                        <li key={s.id ?? i}>
                            <Step part={s} />
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
}
