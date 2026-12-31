'use client';

import Link from 'next/link';
import { Lightbulb } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';
import type { AnswerReviewTopic } from '@/lib/answer-reviews';

/** What answers have in common. It names nobody. */
export function Topics({
    topics,
    managers,
}: {
    topics: AnswerReviewTopic[];
    managers: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    if (!managers)
        return (
            <Alert>
                <AlertDescription>
                    {t('answerReviews.topics.off')}
                </AlertDescription>
            </Alert>
        );
    if (topics.length === 0)
        return (
            <Empty>
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <Lightbulb />
                    </EmptyMedia>
                    <EmptyTitle>{t('answerReviews.topics.empty')}</EmptyTitle>
                    <EmptyDescription>
                        {t('answerReviews.topics.emptyHint')}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    return (
        <section className="grid gap-4">
            <p className="text-sm text-muted-foreground">
                {t('answerReviews.topics.privacy')}
            </p>
            {topics.map((x) => (
                <Card
                    key={`${x.topic}-${x.issue}`}
                    data-testid="answer-review-topic"
                >
                    <CardHeader>
                        <CardTitle>
                            {t(`answerReviews.topics.${x.issue}`, {
                                topic: t(`answerReviews.topic.${x.topic}`),
                            })}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground">
                            {t('answerReviews.topics.count', {
                                count: x.conversations,
                            })}
                        </p>
                    </CardHeader>
                    <CardContent className="grid gap-2 text-sm">
                        <p>{t('answerReviews.topics.look')}</p>
                        <ul className="grid gap-2">
                            {x.examples.map((e) => (
                                <li key={e.conversation.id}>
                                    <Link
                                        href={`/inbox?status=all&c=${e.conversation.id}`}
                                        className="font-medium underline-offset-2 hover:underline"
                                    >
                                        {e.conversation.customer}
                                    </Link>{' '}
                                    <span className="text-xs text-muted-foreground">
                                        {formatDateTime(e.answered_at)}
                                    </span>
                                    <p className="text-muted-foreground">
                                        {e.reason}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            ))}
        </section>
    );
}
