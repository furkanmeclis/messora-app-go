'use client';

import Link from 'next/link';
import {
    ArrowDown,
    ArrowUp,
    BookOpen,
    ChevronRight,
    CircleHelp,
    Clock,
    Headset,
    MessageSquareText,
    Moon,
    UserRound,
    type LucideIcon,
} from 'lucide-react';
import { openAssistant } from '@/components/assistant/events';
import { useFormatDateTime } from '@/components/display-preferences';
import { MessoraMark } from '@/components/messora-logo';
import { OraLogo } from '@/components/ora/ora-icon';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    comparedWith,
    itemKey,
    moreIsWorse,
    sinceYesterday,
    spanWords,
    splitComment,
    unevenPeriods,
} from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Tile, type Tone } from './tile';

type Summary = Schemas['AssistantNightSummary'];

const LOOKS: Record<string, { icon: LucideIcon; tone: Tone }> = {
    waiting: { icon: Clock, tone: 'orange' },
    unanswered: { icon: CircleHelp, tone: 'violet' },
    handovers: { icon: Headset, tone: 'cyan' },
    team_silent: { icon: UserRound, tone: 'pink' },
    ai_replies: { icon: MessageSquareText, tone: 'primary' },
};

/** The page where an unanswered question gets its answer. */
const answerLink = (id: string) => `/ai-knowledge?tab=questions&answer=${id}`;

/** A summary in its window. */
export function SummaryDialog({
    s,
    canAsk,
    onClose,
}: {
    s: Summary | null | undefined;
    /** Whether the member has Ora to talk to. */
    canAsk: boolean;
    onClose: () => void;
}) {
    const t = useT();
    const date = useFormatDateTime();
    return (
        <Dialog open={!!s} onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                // The window takes the focus, not "Ask Ora": an Enter too
                // many would send a message.
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    (e.currentTarget as HTMLElement).focus();
                }}
                className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto sm:max-w-[37rem] sm:p-5"
            >
                <DialogHeader className="flex-row items-start gap-3 pr-8">
                    <Tile icon={Moon} tone="primary" />
                    <span className="min-w-0">
                        <DialogTitle>{t('routines.kinds.summary')}</DialogTitle>
                        <DialogDescription className="mt-1">
                            {s &&
                                t('routines.summary.period', {
                                    from: date(s.from),
                                    to: date(s.to),
                                })}
                        </DialogDescription>
                    </span>
                </DialogHeader>
                {s && <NightSummary s={s} canAsk={canAsk} onLeave={onClose} />}
            </DialogContent>
        </Dialog>
    );
}

/**
 * A summary: what Ora says about it, and the server's figures, each with the
 * list behind it and the summaries before.
 */
function NightSummary({
    s,
    canAsk,
    onLeave,
}: {
    s: Summary;
    canAsk: boolean;
    onLeave: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const { number } = useNumbers();
    const compared = (s.before?.length ?? 0) > 0;
    const since = t(
        sinceYesterday(s)
            ? 'routines.summary.sinceYesterday'
            : 'routines.summary.sincePrevious',
    );
    const uneven = unevenPeriods(s);
    const items = s.items.filter((x) => itemKey(x.key));
    const ask = () => {
        // The questions are customers' words: Ora reads them with its own
        // tools, they are not written as the member's.
        const lines = items.map((x) => {
            const was = comparedWith(s, x.key);
            const before = was
                ? ` (${t('routines.summary.askBefore', { count: was.counts.at(-2)! })})`
                : '';
            return `- ${t(itemKey(x.key)!)}: ${number(x.count)}${before}`;
        });
        openAssistant([t('routines.summary.askText'), '', ...lines].join('\n'));
        onLeave();
    };
    return (
        <div className="min-w-0 space-y-5" data-testid="night-summary">
            {s.comment && (
                <Comment
                    text={s.comment}
                    answer={s.questions.find((q) => q.id)?.id}
                    onAsk={canAsk ? ask : undefined}
                />
            )}
            <section>
                <div className="flex items-baseline gap-3 text-xs text-muted-foreground">
                    <h3 className="flex-1 text-sm font-semibold text-foreground">
                        {t('routines.summary.figures')}
                    </h3>
                    {compared && (
                        <>
                            <span aria-hidden className="max-sm:hidden">
                                {t('routines.summary.last', {
                                    count: s.before!.length + 1,
                                })}
                            </span>
                            <span aria-hidden className="min-w-28 text-right">
                                {since}
                            </span>
                        </>
                    )}
                </div>
                <ul className="divide-y">
                    {items.map((x) => (
                        <FigureRow
                            key={x.key}
                            x={x}
                            was={comparedWith(s, x.key)}
                            since={since}
                            reasons={x.key === 'handovers' ? s.reasons : []}
                        />
                    ))}
                </ul>
                {uneven && (
                    <p className="mt-2 text-xs text-muted-foreground">
                        {uneven === 'last'
                            ? t('routines.summary.lengths', {
                                  now: spanWords(s, locale),
                                  before: spanWords(s.before!.at(-1)!, locale),
                              })
                            : t('routines.summary.olderLengths')}
                    </p>
                )}
            </section>
            {s.questions.length > 0 && (
                <section>
                    <h3 className="text-sm font-semibold">
                        {t('routines.summary.questions')}
                    </h3>
                    <ul className="divide-y">
                        {s.questions.map((q) => (
                            <li
                                key={q.question}
                                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5"
                            >
                                <span className="min-w-40 flex-1 text-sm wrap-anywhere">
                                    {q.question}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {t('routines.summary.asked', {
                                        count: q.asked,
                                    })}
                                </span>
                                {q.id && (
                                    <Button
                                        asChild
                                        variant="link"
                                        size="sm"
                                        className="h-auto p-0"
                                    >
                                        <Link
                                            href={answerLink(q.id)}
                                            aria-label={`${t('routines.summary.addOne')}: ${q.question}`}
                                        >
                                            {t('routines.summary.addOne')}
                                        </Link>
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {s.comment && <WhoSays />}
        </div>
    );
}

function Comment({
    text,
    answer,
    onAsk,
}: {
    text: string;
    /** The first question that waits for an answer. */
    answer: string | undefined;
    onAsk?: () => void;
}) {
    const t = useT();
    const [says, suggests] = splitComment(text);
    return (
        <section
            aria-label={t('routines.summary.comment')}
            className="flex gap-3 rounded-2xl bg-primary/5 p-4"
        >
            <OraLogo className="size-6 shrink-0" />
            <div className="min-w-0 space-y-1.5">
                <p className="text-base leading-snug font-semibold wrap-anywhere">
                    {says}
                </p>
                {suggests && (
                    <p className="text-sm wrap-anywhere text-muted-foreground">
                        {suggests}
                    </p>
                )}
                {(answer || onAsk) && (
                    <div className="flex flex-wrap gap-2 pt-1.5">
                        {answer && (
                            <Button asChild size="sm">
                                <Link href={answerLink(answer)}>
                                    <BookOpen />{' '}
                                    {t('routines.summary.addAnswer')}
                                </Link>
                            </Button>
                        )}
                        {onAsk && (
                            <Button size="sm" variant="outline" onClick={onAsk}>
                                <OraLogo /> {t('routines.summary.ask')}
                            </Button>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}

function FigureRow({
    x,
    was,
    since,
    reasons,
}: {
    x: Schemas['AssistantSummaryItem'];
    was: ReturnType<typeof comparedWith>;
    since: string;
    reasons: Schemas['AIEscalationReason'][];
}) {
    const t = useT();
    const date = useFormatDateTime();
    const { number } = useNumbers();
    const why = (r: string) => {
        const key = `inbox.ai.reasons.${r}` as MessageKey;
        const words = t(key);
        return words === key ? r.replaceAll('_', ' ') : words;
    };
    const more =
        x.conversations !== undefined
            ? t('routines.summary.conversations', { count: x.conversations })
            : x.since
              ? t('routines.summary.since', { when: date(x.since) })
              : reasons
                    .map((r) => `${why(r.reason)}: ${number(r.count)}`)
                    .join(' · ');
    return (
        <li>
            <Link
                href={x.link}
                data-testid={`summary-${x.key}`}
                className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
                <Tile {...LOOKS[x.key]!} className="max-sm:hidden" />
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium wrap-anywhere">
                        {t(itemKey(x.key)!)}
                    </span>
                    {more && (
                        <span className="block text-xs wrap-anywhere text-muted-foreground">
                            {more}
                        </span>
                    )}
                </span>
                {was && <Bars counts={was.counts} />}
                <span className="min-w-8 text-right text-lg font-semibold tabular-nums">
                    {number(x.count)}
                </span>
                {was && (
                    <Change
                        by={was.change}
                        worse={moreIsWorse(x.key)}
                        since={since}
                    />
                )}
                <ChevronRight
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                />
            </Link>
        </li>
    );
}

/** The last summaries' counts as small bars; the last one is this summary. */
function Bars({ counts }: { counts: number[] }) {
    const t = useT();
    const { number } = useNumbers();
    const top = Math.max(1, ...counts);
    return (
        <span
            role="img"
            aria-label={t('routines.summary.lastOf', {
                count: counts.length,
                list: counts.map((n) => number(n)).join(', '),
            })}
            className="flex h-7 shrink-0 items-end gap-[3px]"
        >
            {counts.map((n, i) => (
                <span
                    key={i}
                    className={cn(
                        'w-[5px] rounded-t-[2px]',
                        i === counts.length - 1
                            ? 'bg-primary'
                            : 'bg-primary/30',
                    )}
                    style={{ height: Math.max(2, (n / top) * 28) }}
                />
            ))}
        </span>
    );
}

function Change({
    by,
    worse,
    since,
}: {
    by: number;
    /** Whether more is worse. */
    worse: boolean;
    since: string;
}) {
    const t = useT();
    const { number } = useNumbers();
    const Arrow = by > 0 ? ArrowUp : ArrowDown;
    return (
        <span
            className={cn(
                'flex min-w-10 shrink-0 items-center justify-end gap-0.5 text-xs tabular-nums',
                by === 0 || !worse
                    ? 'text-muted-foreground'
                    : by > 0
                      ? 'text-destructive'
                      : 'text-emerald-700 dark:text-emerald-400',
            )}
        >
            {by === 0 ? (
                <span aria-hidden>{t('routines.summary.same')}</span>
            ) : (
                <>
                    <Arrow aria-hidden className="size-3.5" />
                    <span aria-hidden>{number(Math.abs(by))}</span>
                </>
            )}
            <span className="sr-only">
                {since}:{' '}
                {by === 0
                    ? t('routines.summary.same')
                    : t(
                          by > 0
                              ? 'routines.summary.more'
                              : 'routines.summary.less',
                          { count: Math.abs(by) },
                      )}
            </span>
        </span>
    );
}

/** "Messora counts the figures, Ora adds the comment", with their marks. */
function WhoSays() {
    const t = useT();
    const marks: Record<string, React.ReactNode> = {
        '{messora}': <MessoraMark className="size-4" />,
        '{ora}': <OraLogo className="size-4" />,
    };
    return (
        <p className="border-t pt-4 text-center text-xs text-muted-foreground">
            {t('routines.summary.counted')
                .split(/(\{messora\}|\{ora\})/)
                .map((part, i) =>
                    marks[part] ? (
                        <span
                            key={i}
                            className="inline-flex items-center gap-1 align-middle font-medium text-foreground"
                        >
                            {marks[part]}
                            {part === '{ora}' ? 'Ora' : 'Messora'}
                        </span>
                    ) : (
                        part
                    ),
                )}
        </p>
    );
}
