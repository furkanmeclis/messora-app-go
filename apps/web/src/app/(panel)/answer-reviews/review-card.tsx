'use client';

import Link from 'next/link';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { AnswerReview } from '@/lib/answer-reviews';

/** One review: the answer, each word with its reason, the conversation. It
 * looks the same whatever it says: no colour tells good from bad. */
export function ReviewCard({
    review: r,
    own,
    fresh,
    children,
}: {
    review: AnswerReview;
    /** The reader wrote the answer. */
    own: boolean;
    fresh?: boolean;
    children?: React.ReactNode;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <Card data-testid="answer-review" data-status={r.status}>
            <CardContent className="grid gap-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {fresh && <Badge>{t('answerReviews.mine.new')}</Badge>}
                    <Badge variant="outline">
                        {t(`answerReviews.topic.${r.topic}`)}
                    </Badge>
                    <span>{formatDateTime(r.answered_at)}</span>
                    {r.conversation && <span>{r.conversation.customer}</span>}
                </div>
                <blockquote className="rounded-lg bg-muted p-3 text-sm break-words whitespace-pre-wrap">
                    <span className="sr-only">
                        {own
                            ? t('answerReviews.answer')
                            : t('answerReviews.theirAnswer')}
                    </span>
                    {r.answer}
                </blockquote>
                <dl className="grid gap-3 text-sm">
                    <Finding
                        label={t('answerReviews.helped.label')}
                        value={t(`answerReviews.helped.${r.helped}`)}
                        reason={r.helped_reason}
                    />
                    <Finding
                        label={t('answerReviews.tone.label')}
                        value={t(`answerReviews.tone.${r.tone}`)}
                        reason={r.tone_reason}
                    />
                    <Finding
                        label={t('answerReviews.facts.label')}
                        value={t(`answerReviews.facts.${r.facts}`)}
                        reason={
                            r.facts === 'unknown'
                                ? t('answerReviews.facts.none')
                                : r.facts_reason
                        }
                        more={
                            r.facts_sources.length > 0
                                ? t('answerReviews.facts.sources', {
                                      titles: r.facts_sources.join(', '),
                                  })
                                : undefined
                        }
                    />
                    {r.suggestion && (
                        <Finding
                            label={t('answerReviews.suggestion')}
                            reason={r.suggestion}
                        />
                    )}
                </dl>
                {r.conversation ? (
                    <Link
                        href={`/inbox?status=all&c=${r.conversation.id}`}
                        className="justify-self-start text-sm underline underline-offset-2"
                    >
                        {t('answerReviews.open')}
                    </Link>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        {t('answerReviews.hidden')}
                    </p>
                )}
                {children}
            </CardContent>
        </Card>
    );
}

function Finding({
    label,
    value,
    reason,
    more,
}: {
    label: string;
    value?: string;
    reason: string;
    more?: string;
}) {
    return (
        <div>
            <dt className="font-medium">
                {label}
                {value && (
                    <span className="font-normal text-muted-foreground">
                        {' '}
                        · {value}
                    </span>
                )}
            </dt>
            <dd className="text-muted-foreground">
                {reason}
                {more && <span className="block text-xs">{more}</span>}
            </dd>
        </div>
    );
}
