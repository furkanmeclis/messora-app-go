'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, UserCheck, UserX } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { useFormatDateTime } from '@/components/display-preferences';
import { useLocale, useT } from '@/i18n/client';
import { countryName } from '@/lib/countries';
import type { Schemas } from '@/lib/types';
import { userAction } from '../../../actions';
import { Facts } from '../../admin-table';
import { FactsCard } from '../../detail-page';

export function UserActions({ user }: { user: Schemas['PlatformUser'] }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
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
        </>
    );
}

/** The account's key facts, for the facts column. */
export function UserFacts({ user }: { user: Schemas['PlatformUser'] }) {
    const t = useT();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    return (
        <FactsCard>
            <Facts
                items={[
                    {
                        label: t('platform.users.columns.email'),
                        value: user.email,
                    },
                    {
                        label: t('platform.users.region'),
                        value: user.country
                            ? countryName(user.country, locale)
                            : '—',
                    },
                    {
                        label: t('platform.users.columns.memberships'),
                        value: String(user.membership_count),
                    },
                    {
                        label: t('platform.users.columns.lastLogin'),
                        value: user.last_login_at
                            ? fmt(user.last_login_at)
                            : t('platform.users.never'),
                    },
                    {
                        label: t('platform.tenants.columns.created'),
                        value: fmt(user.created_at),
                    },
                ]}
            />
        </FactsCard>
    );
}
