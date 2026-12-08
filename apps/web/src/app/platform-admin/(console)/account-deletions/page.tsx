import type { Metadata } from 'next';
import Link from 'next/link';
import { UserRoundX } from 'lucide-react';
import {
    Empty,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { ACCOUNT_DELETION_STATUSES } from '@/lib/account-deletion';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Heading } from '../heading';
import {
    AccountDeletionBadge,
    AccountDeletionDetails,
} from './account-deletion-ui';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('privacy.accounts.title') };
}

/** Self-service account deletions: scheduled, cancelled, done, failed. */
export default async function AccountDeletionsPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string }>;
}) {
    const sp = await searchParams;
    const status =
        sp.status &&
        (ACCOUNT_DELETION_STATUSES as readonly string[]).includes(sp.status)
            ? sp.status
            : 'all';
    const q = status === 'all' ? '' : `?status=${status}`;
    const [t, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformAccountDeletion'][]>(
            `/platform/account-deletions${q}`,
        ).then((r) => r.data),
    ]);
    return (
        <>
            <Heading
                icon={<UserRoundX />}
                title={t('privacy.accounts.title')}
                description={t('privacy.accounts.description')}
            />
            <div className="mb-4 flex flex-wrap items-center gap-2">
                {(['all', ...ACCOUNT_DELETION_STATUSES] as string[]).map(
                    (s) => (
                        <Link
                            key={s}
                            href={
                                s === 'all'
                                    ? '/account-deletions'
                                    : `/account-deletions?status=${s}`
                            }
                            className={cn(
                                'rounded-full border px-3 py-1 text-sm',
                                status === s
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {s === 'all'
                                ? t('privacy.admin.all')
                                : t(
                                      `privacy.accounts.statuses.${s}` as MessageKey,
                                  )}
                        </Link>
                    ),
                )}
            </div>
            {list.length === 0 ? (
                <Empty className="rounded-lg border py-12">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <UserRoundX />
                        </EmptyMedia>
                        <EmptyTitle>{t('privacy.accounts.empty')}</EmptyTitle>
                    </EmptyHeader>
                </Empty>
            ) : (
                <ul className="grid gap-2">
                    {list.map((d) => (
                        <li
                            key={d.id}
                            className="grid gap-3 rounded-lg border bg-card p-4"
                            data-testid="admin-account-deletion"
                            data-email={d.email ?? ''}
                        >
                            <div className="flex flex-wrap items-center gap-2">
                                {d.status === 'completed' ? (
                                    <span className="font-medium text-muted-foreground">
                                        {t('privacy.accounts.erased')}
                                    </span>
                                ) : (
                                    <Link
                                        href={`/users/${d.user_id}`}
                                        className="font-medium hover:underline"
                                    >
                                        {d.name}
                                    </Link>
                                )}
                                {d.email && (
                                    <span className="text-sm text-muted-foreground">
                                        {d.email}
                                    </span>
                                )}
                                <span className="ml-auto">
                                    <AccountDeletionBadge status={d.status} />
                                </span>
                            </div>
                            <AccountDeletionDetails deletion={d} />
                            {d.reason && (
                                <p className="text-sm text-muted-foreground">
                                    “{d.reason}”
                                </p>
                            )}
                            {d.error && (
                                <p className="text-sm text-destructive">
                                    {t('privacy.accounts.error', {
                                        attempts: d.attempts,
                                    })}{' '}
                                    {d.error}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
