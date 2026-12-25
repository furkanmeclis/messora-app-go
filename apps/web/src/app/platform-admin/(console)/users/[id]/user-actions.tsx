'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, ShieldOff, UserCheck, UserX } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { resetTwoFactorAction, userAction } from '../../../actions';
import { ReasonField, StepUpDialog } from '../../step-up-dialog';

/** The API's shortest reason and identity note of a reset. */
const NOTE_MIN = 10;

export function UserActions({
    user,
    canResetTwoFactor,
}: {
    user: Schemas['PlatformUser'];
    canResetTwoFactor: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const [resetting, setResetting] = useState(false);
    const run = (op: 'disable' | 'enable' | 'force-password-reset') =>
        start(async () => {
            if (notify(await userAction(user.id, op))) router.refresh();
        });
    return (
        <>
            {user.status === 'active' ? (
                <Button
                    variant="destructive"
                    disabled={pending}
                    onClick={async () => {
                        if (
                            await ask({
                                title: t('platform.user.disableTitle', {
                                    email: user.email,
                                }),
                                description: t('platform.user.disableBody'),
                                confirmLabel: t('platform.user.disable'),
                                destructive: true,
                            })
                        )
                            run('disable');
                    }}
                >
                    <UserX /> {t('platform.user.disable')}
                </Button>
            ) : (
                <Button
                    variant="outline"
                    disabled={pending}
                    onClick={() => run('enable')}
                >
                    <UserCheck /> {t('platform.user.enable')}
                </Button>
            )}
            <Button
                variant="outline"
                disabled={pending}
                onClick={async () => {
                    if (
                        await ask({
                            title: t('platform.user.forceResetTitle'),
                            description: t('platform.user.forceResetBody'),
                            confirmLabel: t('platform.user.forceReset'),
                        })
                    )
                        run('force-password-reset');
                }}
            >
                <KeyRound /> {t('platform.user.forceReset')}
            </Button>
            {canResetTwoFactor &&
                user.mfa_enabled &&
                user.status === 'active' &&
                !user.is_platform_admin && (
                    <Button
                        variant="outline"
                        onClick={() => setResetting(true)}
                        data-testid="reset-two-factor"
                    >
                        <ShieldOff /> {t('platform.user.resetMfa')}
                    </Button>
                )}
            {resetting && (
                <ResetTwoFactor
                    user={user}
                    onClose={() => setResetting(false)}
                />
            )}
        </>
    );
}

/** Who asked, how they were recognised and why, then the admin's own code. */
function ResetTwoFactor({
    user,
    onClose,
}: {
    user: Schemas['PlatformUser'];
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [reason, setReason] = useState('');
    const [check, setCheck] = useState('');
    return (
        <StepUpDialog
            open
            onOpenChange={(o) => {
                if (o) return;
                onClose();
                // After the outcome was read: the button goes with it.
                router.refresh();
            }}
            testId="mfa-reset"
            title={t('platform.user.resetMfaTitle', { email: user.email })}
            description={t('platform.user.resetMfaBody')}
            details={{
                content: (
                    <>
                        <div className="grid gap-1.5">
                            <Label htmlFor="mfa-reset-check">
                                {t('platform.user.resetMfaCheck')}
                            </Label>
                            <Textarea
                                id="mfa-reset-check"
                                value={check}
                                minLength={NOTE_MIN}
                                maxLength={1000}
                                autoFocus
                                placeholder={t(
                                    'platform.user.resetMfaCheckExample',
                                )}
                                aria-describedby="mfa-reset-check-hint"
                                onChange={(e) => setCheck(e.target.value)}
                            />
                            <p
                                id="mfa-reset-check-hint"
                                className="text-xs text-muted-foreground"
                            >
                                {t('platform.user.resetMfaCheckHint')}
                            </p>
                        </div>
                        <ReasonField
                            id="mfa-reset-reason"
                            value={reason}
                            placeholder={t(
                                'platform.user.resetMfaReasonExample',
                            )}
                            hint={t('platform.user.resetMfaReasonHint')}
                            onChange={setReason}
                        />
                    </>
                ),
                ready:
                    reason.trim().length >= NOTE_MIN &&
                    check.trim().length >= NOTE_MIN,
            }}
            summary={t('platform.user.resetMfaSummary', { email: user.email })}
            confirmLabel={t('platform.user.resetMfa')}
            destructive
            onConfirm={(code) =>
                resetTwoFactorAction(user.id, reason, check, code)
            }
            done={{
                title: t('platform.user.resetMfaDoneTitle'),
                body: t('platform.user.resetMfaDone', { email: user.email }),
            }}
        />
    );
}
