'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TriangleAlert } from 'lucide-react';
import { notify } from '@/components/notify';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { setPlatformAnswerReviewsAction } from '../../../answer-review-actions';
import { ConfirmReason } from '../../confirm-reason';

/** The switch (with a reason) and the companies with a permit. */
export function AnswerReviewsSwitch({
    settings: s,
}: {
    settings: Schemas['PlatformAnswerReviews'];
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const label = s.enabled
        ? t('answerReviews.admin.turnOff')
        : t('answerReviews.admin.turnOn');
    return (
        <>
            <Card data-testid="answer-reviews-switch">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        {t('answerReviews.admin.switch')}
                        <Badge variant={s.enabled ? 'default' : 'outline'}>
                            {s.enabled
                                ? t('answerReviews.admin.on')
                                : t('answerReviews.admin.off')}
                        </Badge>
                    </CardTitle>
                    <CardDescription>
                        {t('answerReviews.admin.hint')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                    <Alert>
                        <TriangleAlert className="text-amber-600" />
                        <AlertDescription>
                            {t('answerReviews.admin.legal')}
                        </AlertDescription>
                    </Alert>
                    <div>
                        <ConfirmReason
                            label={label}
                            title={label}
                            description={
                                s.enabled
                                    ? undefined
                                    : t('answerReviews.admin.legal')
                            }
                            variant={s.enabled ? 'outline' : 'default'}
                            testId="answer-reviews-toggle"
                            onConfirm={async (reason) => {
                                const ok = notify(
                                    await setPlatformAnswerReviewsAction(
                                        !s.enabled,
                                        reason,
                                    ),
                                );
                                if (ok) router.refresh();
                                return ok;
                            }}
                        />
                    </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>{t('answerReviews.admin.permits')}</CardTitle>
                    <CardDescription>
                        {t('answerReviews.admin.permitsHint')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {s.permits.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('answerReviews.admin.none')}
                        </p>
                    ) : (
                        <ul className="divide-y">
                            {s.permits.map((p) => (
                                <li key={p.tenant_id} className="py-2 text-sm">
                                    <Link
                                        href={`/tenants/${p.tenant_id}?tab=settings`}
                                        className="font-medium underline-offset-2 hover:underline"
                                    >
                                        {p.tenant_name}
                                    </Link>{' '}
                                    <Badge variant="outline">{p.country}</Badge>
                                    <p className="text-xs text-muted-foreground">
                                        {p.reason} ·{' '}
                                        {formatDateTime(p.created_at)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
        </>
    );
}
