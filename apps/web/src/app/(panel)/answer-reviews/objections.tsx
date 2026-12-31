'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Scale } from 'lucide-react';
import { notify } from '@/components/notify';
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
import { decideAction } from './actions';
import { ReviewCard } from './review-card';
import { WordsForm } from './words-form';

/** Objections that wait for a person. */
export function Objections({ rows }: { rows: AnswerReview[] }) {
    const t = useT();
    const router = useRouter();
    const [busy, start] = useTransition();
    const decide = async (id: string, accept: boolean, note?: string) => {
        const ok = notify(await decideAction(id, accept, note));
        router.refresh(); // decided by somebody else: it goes too
        return ok;
    };
    if (rows.length === 0)
        return (
            <Empty>
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <Scale />
                    </EmptyMedia>
                    <EmptyTitle>
                        {t('answerReviews.objections.empty')}
                    </EmptyTitle>
                    <EmptyDescription>
                        {t('answerReviews.objections.emptyHint')}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    return (
        <section className="grid gap-4">
            {rows.map((r) => (
                <ReviewCard key={r.id} review={r} own={false}>
                    <div className="grid gap-3 border-t pt-3 text-sm">
                        <div>
                            <p className="font-medium">
                                {t('answerReviews.objections.reason')}
                            </p>
                            <p className="break-words whitespace-pre-wrap">
                                {r.objection}
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                    start(async () => {
                                        await decide(r.id, true);
                                    })
                                }
                            >
                                {t('answerReviews.objections.accept')}
                            </Button>
                            <WordsForm
                                action={t('answerReviews.objections.refuse')}
                                title={t('answerReviews.objections.why')}
                                hint={t('answerReviews.objections.noteHint')}
                                label={t('answerReviews.objections.note')}
                                onSend={(note) => decide(r.id, false, note)}
                            />
                        </div>
                    </div>
                </ReviewCard>
            ))}
        </section>
    );
}
