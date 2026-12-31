'use client';

import { useEffect, useState, useTransition } from 'react';
import { Download, MessageSquareText } from 'lucide-react';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';
import type { AnswerReview } from '@/lib/answer-reviews';
import {
    exportAnswerReviewsAction,
    moreAnswerReviewsAction,
    objectAction,
    seenAnswerReviewsAction,
} from './actions';
import { ReviewCard } from './review-card';
import { WordsForm } from './words-form';

/** The member's own reviews. What is on the screen counts as read: only then
 * can managers learn anything of it. */
export function MyReviews({
    rows: first,
    next: firstNext,
    enabled,
}: {
    rows: AnswerReview[];
    next?: string;
    enabled: boolean;
}) {
    const t = useT();
    const [rows, setRows] = useState(first);
    const [next, setNext] = useState(firstNext);
    const [busy, start] = useTransition();
    useEffect(() => {
        const ids = rows.filter((r) => !r.seen_at).map((r) => r.id);
        if (ids.length > 0) void seenAnswerReviewsAction(ids.slice(0, 100));
    }, [rows]);
    const download = () =>
        start(async () => {
            const r = await exportAnswerReviewsAction();
            if (!notify(r)) return;
            const url = URL.createObjectURL(
                new Blob([JSON.stringify(r.data, null, 2)], {
                    type: 'application/json',
                }),
            );
            const a = document.createElement('a');
            a.href = url;
            a.download = 'answer-reviews.json';
            a.click();
            URL.revokeObjectURL(url);
        });
    return (
        <section className="grid gap-4">
            {!enabled && (
                <Alert>
                    <AlertDescription>
                        {rows.length > 0
                            ? t('answerReviews.offKept')
                            : t('answerReviews.off')}
                    </AlertDescription>
                </Alert>
            )}
            {rows.length > 0 && (
                <Button
                    size="sm"
                    variant="outline"
                    className="justify-self-end"
                    disabled={busy}
                    onClick={download}
                >
                    <Download />
                    {t('answerReviews.mine.copy')}
                </Button>
            )}
            {rows.map((r) => (
                <ReviewCard key={r.id} review={r} own fresh={!r.seen_at}>
                    <MyObjection
                        review={r}
                        onChange={(n) =>
                            setRows((all) =>
                                all.map((x) => (x.id === n.id ? n : x)),
                            )
                        }
                    />
                </ReviewCard>
            ))}
            {next && (
                <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                        start(async () => {
                            const r = await moreAnswerReviewsAction(next);
                            if (!notify(r)) return;
                            setRows((all) => [...all, ...r.data.rows]);
                            setNext(r.data.next);
                        })
                    }
                >
                    {t('answerReviews.mine.more')}
                </Button>
            )}
            {rows.length === 0 && enabled && (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <MessageSquareText />
                        </EmptyMedia>
                        <EmptyTitle>{t('answerReviews.mine.empty')}</EmptyTitle>
                        <EmptyDescription>
                            {t('answerReviews.mine.emptyHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            )}
        </section>
    );
}

function MyObjection({
    review: r,
    onChange,
}: {
    review: AnswerReview;
    onChange: (r: AnswerReview) => void;
}) {
    const t = useT();
    if (r.status === 'open')
        return (
            <div>
                <WordsForm
                    action={t('answerReviews.objection.action')}
                    title={t('answerReviews.objection.title')}
                    hint={t('answerReviews.objection.hint')}
                    label={t('answerReviews.objection.reason')}
                    onSend={async (text) => {
                        const res = await objectAction(r.id, text);
                        if (!notify(res)) return false;
                        onChange(res.data);
                        return true;
                    }}
                />
            </div>
        );
    return (
        <div className="grid gap-1 border-t pt-3 text-sm">
            <p className="font-medium">
                {r.status === 'objected'
                    ? t('answerReviews.objection.waiting')
                    : t('answerReviews.objection.kept', {
                          note: r.decision_note,
                      })}
            </p>
            <p className="break-words whitespace-pre-wrap text-muted-foreground">
                {t('answerReviews.objection.yours', { text: r.objection })}
            </p>
        </div>
    );
}
