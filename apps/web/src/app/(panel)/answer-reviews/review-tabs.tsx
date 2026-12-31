'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { AnswerReviewState, View } from '@/lib/answer-reviews';
import { cn } from '@/lib/utils';

/** The page's parts, each with its own address. */
export function ReviewTabs({
    view,
    views,
    state,
}: {
    view: View;
    views: View[];
    state: AnswerReviewState;
}) {
    const t = useT();
    if (views.length < 2) return null;
    const waiting: Partial<Record<View, number>> = {
        mine: state.unseen,
        objections: state.objections,
    };
    return (
        <nav
            aria-label={t('answerReviews.view.label')}
            className="mb-4 flex gap-1 overflow-x-auto border-b"
        >
            {views.map((v) => (
                <Link
                    key={v}
                    href={
                        v === 'mine'
                            ? '/answer-reviews'
                            : `/answer-reviews?view=${v}`
                    }
                    aria-current={v === view ? 'page' : undefined}
                    className={cn(
                        '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset',
                        v === view
                            ? 'border-foreground text-foreground'
                            : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                >
                    {t(`answerReviews.view.${v}`)}
                    {!!waiting[v] && (
                        <Badge variant="secondary">{waiting[v]}</Badge>
                    )}
                </Link>
            ))}
        </nav>
    );
}
