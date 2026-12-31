'use client';

import { useFormatDateTime } from '@/components/display-preferences';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useT } from '@/i18n/client';
import { aboutLines, type AnswerReviewState } from '@/lib/answer-reviews';

/** What is reviewed, why, for how long, and the member's rights. */
export function About({ state }: { state: AnswerReviewState }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    return (
        <Card data-testid="answer-reviews-about">
            <CardHeader>
                <CardTitle>{t('answerReviews.about.title')}</CardTitle>
                {state.enabled_at && (
                    <CardDescription>
                        {t('answerReviews.about.since', {
                            date: formatDateTime(state.enabled_at),
                        })}
                    </CardDescription>
                )}
            </CardHeader>
            <CardContent>
                <ul className="grid gap-2 text-sm text-muted-foreground">
                    {aboutLines(state.managers).map((l) => (
                        <li key={l}>
                            {t(`answerReviews.about.${l}`, {
                                days: String(state.retention_days),
                            })}
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}
