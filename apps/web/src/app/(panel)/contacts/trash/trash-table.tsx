'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw, Trash2 } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { trashAction, trashPageAction } from '../actions';

type Row = Schemas['TrashedContact'];

/** Deleted contacts: restore them, or delete them for good. */
export function TrashTable({
    initial,
    next,
}: {
    initial: Row[];
    next?: string;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const formatDateTime = useFormatDateTime();
    const [busy, start] = useTransition();
    const { rows, paging, reset } = useCursorRows({
        initial,
        initialCursor: next,
        rowId: (x) => x.id,
        fetchPage: async (cursor) => {
            const r = await trashPageAction(cursor);
            return notify(r) ? r.data : null;
        },
    });
    const nameOf = (x: Row) =>
        x.name || x.profile_name || x.phone || t('contacts.whatsappUser');
    const run = (
        action: 'restore' | 'erase',
        ids: string[],
        done?: () => void,
    ) =>
        start(async () => {
            const r = await trashAction(action, ids);
            if (!r.ok) {
                notify(r);
                return;
            }
            notify({
                ok: true,
                data: undefined,
                message: t(
                    action === 'restore'
                        ? 'contacts.trash.restored'
                        : 'contacts.trash.erasedDone',
                    { count: r.data },
                ),
            });
            done?.();
            // The pages after the first have moved up: start over.
            const first = await trashPageAction('1');
            if (first.ok) reset(first.data.items, first.data.next);
            router.refresh();
        });
    const erase = async (ids: string[], done?: () => void) => {
        if (
            await ask({
                destructive: true,
                title: t('contacts.trash.eraseTitle', { count: ids.length }),
                description: t('contacts.trash.eraseBody'),
                confirmLabel: t('contacts.trash.erase'),
            })
        )
            run('erase', ids, done);
    };
    const date = (at: string) => (
        <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateTime(at)}
        </span>
    );
    const columns: ClientColumn<Row>[] = [
        {
            id: 'name',
            header: t('contacts.trash.name'),
            hideable: false,
            sortValue: nameOf,
            cell: (x) => <span className="font-medium">{nameOf(x)}</span>,
        },
        {
            id: 'phone',
            header: t('contacts.trash.phone'),
            sortValue: (x) => x.phone,
            cell: (x) => <span className="tabular-nums">{x.phone ?? '—'}</span>,
        },
        {
            id: 'deleted',
            header: t('contacts.trash.deleted'),
            sortValue: (x) => new Date(x.deleted_at),
            cell: (x) => date(x.deleted_at),
        },
        {
            id: 'by',
            header: t('contacts.trash.by'),
            sortValue: (x) => x.deleted_by?.name,
            cell: (x) => x.deleted_by?.name ?? '—',
        },
        {
            id: 'erased',
            header: t('contacts.trash.erased'),
            sortValue: (x) => new Date(x.erased_at),
            cell: (x) => date(x.erased_at),
        },
    ];
    return (
        <ClientDataTable
            rows={rows}
            columns={columns}
            rowId={(x) => x.id}
            storageKey="contacts-trash"
            rowTestId="trash-row"
            rowLabel={nameOf}
            paging={paging}
            searchPlaceholder={t('contacts.trash.search')}
            searchText={(x) => `${x.name} ${x.profile_name} ${x.phone ?? ''}`}
            selectable
            bulkActions={(ids, clear) => (
                <>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => run('restore', ids, clear)}
                    >
                        <RotateCcw /> {t('contacts.trash.restore')}
                    </Button>
                    <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy}
                        onClick={() => void erase(ids, clear)}
                    >
                        <Trash2 /> {t('contacts.trash.erase')}
                    </Button>
                </>
            )}
            rowActions={(x) => (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => run('restore', [x.id])}
                    data-testid="restore"
                >
                    <RotateCcw /> {t('contacts.trash.restore')}
                </Button>
            )}
            rowMenu={(x) => [
                [
                    {
                        id: 'restore',
                        label: t('contacts.trash.restore'),
                        icon: RotateCcw,
                        run: () => run('restore', [x.id]),
                    },
                    {
                        id: 'erase',
                        label: t('contacts.trash.erase'),
                        icon: Trash2,
                        danger: true,
                        run: () => void erase([x.id]),
                    },
                ],
            ]}
            empty={
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <Trash2 />
                        </EmptyMedia>
                        <EmptyTitle>{t('contacts.trash.empty')}</EmptyTitle>
                        <EmptyDescription>
                            {t('contacts.trash.emptyHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            }
        />
    );
}
