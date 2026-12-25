import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { UserRound } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import {
    AccountDeletionBadge,
    AccountDeletionDetails,
} from '../../account-deletions/account-deletion-ui';
import { AdminDetailPage, FactsCard } from '../../detail-page';
import { PurgeDialog } from '../../purge-dialog';
import { UserBadges } from '../user-badges';
import { UserActions } from './user-actions';
import {
    UserCompanies,
    UserDevices,
    UserFacts,
    UserHistory,
    UserSessions,
    UserTickets,
    UserTiles,
} from './user-sections';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('platform.users.title') };
}

export default async function UserPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const [t, me, detail, history] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['PlatformUserDetail']>(`/platform/users/${id}`)
            .then((r) => r.data)
            .catch((err) => {
                if (
                    err instanceof ApiError &&
                    (err.status === 404 || err.status === 422)
                )
                    return null;
                throw err;
            }),
        // The page still shows when the log cannot be read.
        papi<Schemas['PlatformAuditLog'][]>(
            `/platform/audit-logs?entity_id=${encodeURIComponent(id)}&limit=10`,
        )
            .then((r) => r.data)
            .catch(() => null),
    ]);
    if (!detail) notFound();
    const u = detail.user;
    return (
        <AdminDetailPage
            back={{ href: '/users', label: t('platform.user.back') }}
            icon={<UserRound />}
            title={u.name}
            description={u.email}
            status={<UserBadges user={u} t={t} />}
            actions={
                <UserActions
                    user={u}
                    canResetTwoFactor={me.can_reset_two_factor}
                />
            }
            facts={
                <>
                    <UserFacts detail={detail} />
                    {detail.account_deletion && (
                        <Card data-testid="user-account-deletion">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    {t('privacy.accounts.card')}
                                    <AccountDeletionBadge
                                        status={detail.account_deletion.status}
                                    />
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <AccountDeletionDetails
                                    deletion={detail.account_deletion}
                                />
                            </CardContent>
                        </Card>
                    )}
                    {!u.is_platform_admin && (
                        <FactsCard
                            title={t('platform.purge.section')}
                            data-testid="user-purge"
                        >
                            <p className="text-muted-foreground">
                                {t('platform.purge.accountBody')}
                            </p>
                            <PurgeDialog
                                kind="account"
                                targetId={u.id}
                                name={u.name}
                                back="/users"
                            />
                        </FactsCard>
                    )}
                </>
            }
        >
            <div className="grid gap-6">
                <UserTiles detail={detail} />
                <UserCompanies detail={detail} />
                <UserSessions detail={detail} />
                <UserDevices detail={detail} />
                <UserTickets detail={detail} />
                <UserHistory rows={history} />
            </div>
        </AdminDetailPage>
    );
}
