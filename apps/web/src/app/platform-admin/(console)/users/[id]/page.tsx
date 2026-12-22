import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getT } from '@/i18n/server';
import { ApiError } from '@/lib/server/api';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import {
    AccountDeletionBadge,
    AccountDeletionDetails,
} from '../../account-deletions/account-deletion-ui';
import { AdminDetailPage } from '../../detail-page';
import { UserBadges } from '../user-badges';
import { UserActions, UserFacts } from './user-actions';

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
    const [t, detail] = await Promise.all([
        getT(),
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
            actions={<UserActions user={u} />}
            facts={
                <>
                    <UserFacts user={u} />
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
                </>
            }
        >
            <Card>
                <CardHeader>
                    <CardTitle>{t('platform.user.memberships')}</CardTitle>
                </CardHeader>
                <CardContent>
                    {detail.memberships.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('platform.user.none')}
                        </p>
                    ) : (
                        <ul className="grid gap-2">
                            {detail.memberships.map((m) => (
                                <li
                                    key={m.tenant.id}
                                    className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm"
                                >
                                    <Link
                                        href={`/tenants/${m.tenant.id}`}
                                        className="font-medium hover:underline"
                                    >
                                        {m.tenant.name}
                                    </Link>
                                    <span className="font-mono text-xs text-muted-foreground">
                                        {m.tenant.slug}
                                    </span>
                                    <Badge
                                        variant="outline"
                                        className="ml-auto"
                                    >
                                        {t(
                                            `settings.security.roles.${m.role as 'owner'}`,
                                        )}
                                    </Badge>
                                    {m.status !== 'active' && (
                                        <Badge variant="outline">
                                            {t('platform.users.disabled')}
                                        </Badge>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
        </AdminDetailPage>
    );
}
