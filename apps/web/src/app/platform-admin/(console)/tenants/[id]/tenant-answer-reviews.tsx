'use client';

import { useRouter } from 'next/navigation';
import { MessageSquareText } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { permitAnswerReviewsAction } from '../../../answer-review-actions';
import { ConfirmReason } from '../../confirm-reason';
import { SettingsSection } from '../../settings-section';

/** The company's answer reviews and the permit it needs in Europe. */
export function TenantAnswerReviews({
    tenantId,
    state: s,
}: {
    tenantId: string;
    state: Schemas['PlatformTenantAnswerReviews'];
}) {
    const t = useT();
    const router = useRouter();
    const label = s.permitted
        ? t('answerReviews.admin.end')
        : t('answerReviews.admin.give');
    return (
        <SettingsSection
            icon={<MessageSquareText />}
            title={t('answerReviews.admin.title')}
            description={t('answerReviews.admin.tenantHint')}
            data-testid="tenant-answer-reviews"
        >
            <div className="grid gap-3 text-sm">
                <div className="flex flex-wrap gap-1.5">
                    <Badge variant={s.enabled ? 'default' : 'outline'}>
                        {s.enabled
                            ? t('answerReviews.admin.companyOn')
                            : t('answerReviews.admin.companyOff')}
                    </Badge>
                    {s.managers && (
                        <Badge variant="outline">
                            {t('answerReviews.admin.managers')}
                        </Badge>
                    )}
                    <Badge variant="outline">
                        {s.permit_needed
                            ? t('answerReviews.admin.needed', {
                                  country: s.country,
                              })
                            : t('answerReviews.admin.notNeeded', {
                                  country: s.country,
                              })}
                    </Badge>
                    {s.permitted && (
                        <Badge variant="secondary">
                            {t('answerReviews.admin.permitted')}
                        </Badge>
                    )}
                </div>
                {(s.permit_needed || s.permitted) && (
                    <div>
                        <ConfirmReason
                            label={label}
                            title={label}
                            description={
                                s.permitted
                                    ? t('answerReviews.admin.endHint')
                                    : t('answerReviews.admin.legal')
                            }
                            testId="tenant-answer-reviews-permit"
                            onConfirm={async (reason) => {
                                const ok = notify(
                                    await permitAnswerReviewsAction(
                                        tenantId,
                                        !s.permitted,
                                        reason,
                                    ),
                                );
                                if (ok) router.refresh();
                                return ok;
                            }}
                        />
                    </div>
                )}
            </div>
        </SettingsSection>
    );
}
