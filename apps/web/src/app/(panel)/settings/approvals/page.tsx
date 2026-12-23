import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import type { Schemas, User } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { ApprovalsClient } from './approvals-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.approvals.title') };
}

/** Settings › Approvals: pending and decided requests, always-allow. */
export default async function ApprovalsPage({
    searchParams,
}: {
    searchParams: Promise<{ request?: string }>;
}) {
    const { request } = await searchParams;
    await requirePermission('approvals.manage');
    const [pending, decided, policies, users] = await Promise.all([
        api<Schemas['ApprovalRequest'][]>('/approvals?status=pending').then(
            (r) => r.data,
        ),
        api<Schemas['ApprovalRequest'][]>('/approvals').then((r) =>
            r.data.filter((x) => x.status !== 'pending'),
        ),
        api<Schemas['ApprovalPolicy'][]>('/approval-policies').then(
            (r) => r.data,
        ),
        api<User[]>('/users')
            .then((r) => r.data.filter((u) => u.status === 'active'))
            .catch(() => [] as User[]),
    ]);
    return (
        <>
            <SettingsHeading page="approvals" />
            <ApprovalsClient
                pending={pending}
                decided={decided}
                policies={policies}
                requested={request}
                users={users.map((u) => ({ id: u.id, name: u.name }))}
            />
        </>
    );
}
