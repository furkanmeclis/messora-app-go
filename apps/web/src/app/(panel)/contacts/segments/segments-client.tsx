'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense, use } from 'react';
import { ExternalLink, Filter, Pencil, Trash2, UsersRound } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { TableEmpty } from '@/components/table-empty';
import { useFormatDateTime } from '@/components/display-preferences';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import type { MenuGroup } from '@/components/context-menu';
import { deleteSegmentAction } from '../actions';
import { RowActions } from '../row-actions';
import { useNumbers, useT } from '@/i18n/client';
import type { Segment } from '@/lib/types';
import { countRules, fromDefinition } from './segment-tree';
import { HelpLink } from '@/components/help-link';

type Counts = Promise<Record<string, number | null>>;

/** How many people are in the segment now ("—" when its rules are broken). */
function Count({ id, counts }: { id: string; counts: Counts }) {
    const { number } = useNumbers();
    const n = use(counts)[id];
    return <span className="tabular-nums">{n == null ? '—' : number(n)}</span>;
}

export function SegmentTable({
    segments,
    counts,
    canContacts,
    canManage,
}: {
    segments: Segment[];
    /** Arrives after the page: counting takes longer than listing. */
    counts: Counts;
    canManage: boolean;
    canContacts: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const rules = new Map(
        segments.map((s) => [s.id, countRules(fromDefinition(s.definition))]),
    );
    const ask = useConfirm();
    const menu = (s: Segment): MenuGroup[] => [
        [
            {
                id: 'open',
                label: t('contacts.bulk.open'),
                icon: ExternalLink,
                run: () => router.push(`/contacts/segments/${s.id}`),
            },
            ...(canContacts
                ? [
                      {
                          id: 'contacts',
                          label: t('contacts.segments.show'),
                          icon: UsersRound,
                          run: () =>
                              router.push(`/contacts?segment_id=${s.id}`),
                      },
                  ]
                : []),
        ],
        canManage
            ? [
                  {
                      id: 'edit',
                      label: t('common.edit'),
                      icon: Pencil,
                      run: () =>
                          router.push(
                              `/contacts/segments/${s.id}?tab=definition`,
                          ),
                  },
                  {
                      id: 'delete',
                      label: t('common.delete'),
                      icon: Trash2,
                      danger: true,
                      run: async () => {
                          if (
                              await ask({
                                  destructive: true,
                                  title: t('contacts.segments.deleteTitle', {
                                      name: s.name,
                                  }),
                                  description: t(
                                      'contacts.segments.deleteBody',
                                  ),
                                  confirmLabel: t(
                                      'contacts.segments.deleteConfirm',
                                  ),
                              })
                          )
                              notify(await deleteSegmentAction(s.id));
                      },
                  },
              ]
            : [],
    ];
    return (
        <ClientDataTable
            rows={segments}
            rowId={(s) => s.id}
            storageKey="segments"
            initialSort="name"
            searchText={(s) => `${s.name} ${s.description}`}
            searchPlaceholder={t('table.search')}
            empty={
                <TableEmpty
                    icon={Filter}
                    title={t('contacts.segments.empty')}
                    hint={t('contacts.segments.emptyHint')}
                >
                    <HelpLink article="contacts-and-import" />
                </TableEmpty>
            }
            columns={[
                {
                    id: 'name',
                    header: t('contacts.fields.name'),
                    hideable: false,
                    sortValue: (s) => s.name,
                    cell: (s) => (
                        <div className="min-w-0">
                            <Link
                                href={`/contacts/segments/${s.id}`}
                                title={s.name}
                                className="block max-w-52 truncate font-medium hover:underline lg:max-w-md"
                            >
                                {s.name}
                            </Link>
                            {s.description && (
                                <div className="max-w-52 truncate text-xs text-muted-foreground lg:max-w-md">
                                    {s.description}
                                </div>
                            )}
                        </div>
                    ),
                },
                {
                    id: 'contacts',
                    header: t('contacts.title'),
                    className: 'text-right',
                    cell: (s) => (
                        <Suspense
                            fallback={
                                <span className="text-muted-foreground">…</span>
                            }
                        >
                            <Count id={s.id} counts={counts} />
                        </Suspense>
                    ),
                },
                {
                    id: 'rules',
                    header: t('contacts.segments.rules'),
                    className: 'text-right',
                    defaultHidden: true,
                    sortValue: (s) => rules.get(s.id) ?? 0,
                    cell: (s) => (
                        <span className="tabular-nums">{rules.get(s.id)}</span>
                    ),
                },
                {
                    id: 'updated',
                    header: t('contacts.segments.updated'),
                    sortValue: (s) => s.updated_at,
                    cell: (s) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(s.updated_at)}
                        </span>
                    ),
                },
            ]}
            rowActions={(s) => <RowActions name={s.name} groups={menu(s)} />}
            rowMenu={menu}
            rowLabel={(s) => s.name}
            onRowClick={(s) => router.push(`/contacts/segments/${s.id}`)}
        />
    );
}
