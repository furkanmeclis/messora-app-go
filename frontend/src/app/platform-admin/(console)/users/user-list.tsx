'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Copy, Eye, Mail, Users } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import {
    ClearFilters,
    EmptyState,
    FilterSelect,
    SearchBox,
    ServerTable,
    StatusChips,
    type AdminColumn,
} from '../admin-table';
import { UserBadges } from './user-badges';

type User = Schemas['PlatformUser'];

/** Accounts across every company. */
export function UserList({
    rows,
    total,
    page,
    pageSize,
    sort,
}: {
    rows: User[];
    total: number;
    page: number;
    pageSize: number;
    sort?: string;
}) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const columns: AdminColumn<User>[] = [
        {
            id: 'name',
            header: t('platform.users.columns.name'),
            hideable: false,
            sort: { asc: 'email_asc', desc: 'email_desc' },
            csv: (u) => u.name,
            cell: (u) => (
                <div className="min-w-0">
                    <Link
                        href={`/users/${u.id}`}
                        className="font-medium hover:underline"
                    >
                        {u.name}
                    </Link>
                    <div className="truncate text-xs text-muted-foreground">
                        {u.email}
                    </div>
                </div>
            ),
        },
        {
            id: 'email',
            header: t('platform.users.columns.email'),
            defaultHidden: true,
            csv: (u) => u.email,
            cell: (u) => <span className="text-sm">{u.email}</span>,
        },
        {
            id: 'status',
            header: t('platform.users.columns.status'),
            csv: (u) => u.status,
            cell: (u) => (
                <div className="flex flex-wrap gap-1">
                    <UserBadges user={u} t={t} />
                </div>
            ),
        },
        {
            id: 'memberships',
            header: t('platform.users.columns.memberships'),
            className: 'text-right',
            csv: (u) => u.membership_count,
            cell: (u) => (
                <span className="tabular-nums">{u.membership_count}</span>
            ),
        },
        {
            id: 'lastLogin',
            header: t('platform.users.columns.lastLogin'),
            sort: { asc: 'last_login', desc: 'last_login' },
            csv: (u) => u.last_login_at,
            cell: (u) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {u.last_login_at
                        ? fmt(u.last_login_at)
                        : t('platform.users.never')}
                </span>
            ),
        },
        {
            id: 'created',
            header: t('platform.tenants.columns.created'),
            sort: { asc: 'oldest', desc: 'newest' },
            csv: (u) => u.created_at,
            cell: (u) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(u.created_at)}
                </span>
            ),
        },
    ];
    return (
        <ServerTable
            rows={rows}
            total={total}
            page={page}
            pageSize={pageSize}
            sort={sort}
            columns={columns}
            rowId={(u) => u.id}
            storageKey="users"
            csvName="accounts"
            rowTestId="user-row"
            onRowClick={(u) => router.push(`/users/${u.id}`)}
            rowMenu={(u) => [
                [
                    {
                        id: 'open',
                        label: t('admin.table.open'),
                        icon: Eye,
                        run: () => router.push(`/users/${u.id}`),
                    },
                    {
                        id: 'mail',
                        label: t('admin.users.copyEmail'),
                        icon: Mail,
                        run: () => void navigator.clipboard.writeText(u.email),
                    },
                    {
                        id: 'copy',
                        label: t('admin.table.copyId'),
                        icon: Copy,
                        run: () => void navigator.clipboard.writeText(u.id),
                    },
                ],
            ]}
            toolbar={
                <>
                    <SearchBox placeholder={t('platform.users.search')} />
                    <StatusChips
                        allLabel={t('admin.table.all')}
                        chips={[
                            {
                                value: 'active',
                                label: t('platform.users.active'),
                                tone: 'good',
                            },
                            {
                                value: 'disabled',
                                label: t('platform.users.disabled'),
                                tone: 'bad',
                            },
                        ]}
                    />
                    <FilterSelect
                        param="mfa"
                        label={t('admin.users.anyMfa')}
                        options={[
                            { value: 'true', label: t('admin.users.mfaOn') },
                            { value: 'false', label: t('admin.users.mfaOff') },
                        ]}
                    />
                    <FilterSelect
                        param="platform_admin"
                        label={t('admin.users.anyRole')}
                        options={[
                            { value: 'true', label: t('platform.users.admin') },
                            {
                                value: 'false',
                                label: t('admin.users.notAdmin'),
                            },
                        ]}
                    />
                    <ClearFilters
                        keys={['q', 'status', 'mfa', 'platform_admin']}
                    />
                </>
            }
            empty={
                <EmptyState
                    icon={<Users />}
                    title={t('platform.users.empty')}
                    hint={t('admin.table.emptyHint')}
                />
            }
        />
    );
}
