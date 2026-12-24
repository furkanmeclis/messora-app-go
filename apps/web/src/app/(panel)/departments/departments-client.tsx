'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Network } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { Badge } from '@/components/ui/badge';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Segmented } from '@/components/ui/segmented';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

type Department = Schemas['Department'];
type View = 'active' | 'archived';

/** The departments of the company, active or archived. */
export function DepartmentsClient({
    departments,
}: {
    departments: Department[];
}) {
    const t = useT();
    const router = useRouter();
    const [view, setView] = useState<View>('active');
    const active = departments.filter((d) => d.status === 'active');
    const archived = departments.filter((d) => d.status !== 'active');
    const rows = view === 'active' ? active : archived;
    const columns: ClientColumn<Department>[] = [
        {
            id: 'name',
            header: t('departments.fields.name'),
            hideable: false,
            sortValue: (d) => d.name,
            className: 'whitespace-normal',
            cell: (d) => (
                <div className="min-w-48">
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            className="font-medium hover:underline"
                            href={`/departments/${d.id}`}
                        >
                            {d.name}
                        </Link>
                        {d.is_default && (
                            <Badge variant="secondary">
                                {t('departments.isDefault')}
                            </Badge>
                        )}
                    </div>
                    {d.description && (
                        <p className="line-clamp-1 max-w-md text-xs text-muted-foreground">
                            {d.description}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'code',
            header: t('departments.fields.code'),
            sortValue: (d) => d.code,
            cell: (d) => (
                <code className="text-xs text-muted-foreground">@{d.code}</code>
            ),
        },
        {
            id: 'assignment',
            header: t('departments.fields.assignmentMode'),
            sortValue: (d) => d.assignment_mode,
            cell: (d) => t(`departments.assignmentShort.${d.assignment_mode}`),
        },
        {
            id: 'members',
            header: t('departments.membersTitle'),
            sortValue: (d) => d.member_count,
            cell: (d) =>
                d.member_count === 0 && d.status === 'active' ? (
                    <Badge
                        variant="outline"
                        className="border-warning/60 text-foreground"
                    >
                        {t('departments.noMembers')}
                    </Badge>
                ) : (
                    <span className="tabular-nums">{d.member_count}</span>
                ),
        },
    ];
    return (
        <ClientDataTable
            rows={rows}
            columns={columns}
            rowId={(d) => d.id}
            storageKey="departments"
            rowTestId="department-row"
            searchText={(d) => `${d.name} ${d.code} ${d.description}`}
            onRowClick={(d) => router.push(`/departments/${d.id}`)}
            rowActions={() => (
                <ChevronRight
                    aria-hidden
                    className="size-4 text-muted-foreground"
                />
            )}
            toolbar={
                <Segmented
                    aria-label={t('departments.title')}
                    value={view}
                    onValueChange={setView}
                    options={[
                        {
                            value: 'active',
                            label: `${t('departments.active')} (${active.length})`,
                        },
                        {
                            value: 'archived',
                            label: `${t('departments.archived')} (${archived.length})`,
                        },
                    ]}
                />
            }
            empty={
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <Network />
                        </EmptyMedia>
                        <EmptyTitle>
                            {t(
                                view === 'active'
                                    ? 'departments.noDepartments'
                                    : 'departments.noArchived',
                            )}
                        </EmptyTitle>
                        {view === 'active' && (
                            <EmptyDescription>
                                {t('departments.noDepartmentsHint')}
                            </EmptyDescription>
                        )}
                    </EmptyHeader>
                </Empty>
            }
        />
    );
}
