import type { Metadata } from 'next';
import { UserRoundX } from 'lucide-react';
import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { ACCOUNT_DELETION_STATUSES } from '@/lib/account-deletion';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { AccountDeletionList } from './account-deletion-ui';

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
        <AdminListPage
            icon={<UserRoundX />}
            title={t('privacy.accounts.title')}
            description={t('privacy.accounts.description')}
            filters={{
                chips: {
                    allLabel: t('privacy.admin.all'),
                    chips: ACCOUNT_DELETION_STATUSES.map((s) => ({
                        value: s,
                        label: t(
                            `privacy.accounts.statuses.${s}` as MessageKey,
                        ),
                        tone:
                            s === 'failed'
                                ? 'bad'
                                : s === 'scheduled' || s === 'running'
                                  ? 'warn'
                                  : s === 'completed'
                                    ? 'good'
                                    : 'muted',
                    })),
                },
            }}
        >
            <AccountDeletionList rows={list} />
        </AdminListPage>
    );
}
