'use client';

import { useDiscountSummary } from '@/components/referrals';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

/** "You were invited": what the invitation gives, never who sent it. */
export function InviteNote({
    invitation,
}: {
    invitation: Schemas['SignupInvite'];
}) {
    const t = useT();
    const discount = useDiscountSummary();
    return (
        <span data-testid="signup-invited">
            <strong className="block font-semibold">
                {t('referrals.signup.invited')}
            </strong>
            {invitation.trial_days > 0 &&
                t('referrals.signup.trial', {
                    days: String(invitation.trial_days),
                })}
            {invitation.discount && (
                <>
                    {invitation.trial_days > 0 && ' '}
                    {t('referrals.signup.discount', {
                        discount: discount(invitation.discount),
                    })}
                </>
            )}
        </span>
    );
}
