'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import {
    ExternalLink,
    FolderPlus,
    Pencil,
    Trash2,
    UsersRound,
} from 'lucide-react';
import { FormStatus, TextField, fieldError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDateTime } from '@/components/display-preferences';
import { useOpenFromQuery } from '@/hooks/use-open-from-query';
import { useNumbers, useT } from '@/i18n/client';
import type { ActionResult, ContactGroup } from '@/lib/types';
import { deleteGroupAction, saveGroupAction } from '../actions';
import { FormButtons } from '../form-buttons';
import { RowActions } from '../row-actions';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import type { MenuGroup } from '@/components/context-menu';
import { useSubmit } from '../use-submit';
import { useRouter } from 'next/navigation';
import { ClientDataTable } from '@/components/client-data-table';
import { TableEmpty } from '@/components/table-empty';

/** ?new=1 (the command palette's quick action) opens the create dialog. */
function OpenFromQuery({ open }: { open: (o: boolean) => void }) {
    useOpenFromQuery(open);
    return null;
}

export function GroupDialog({
    group,
    onClose,
    second = false,
}: {
    /** The group to edit: the dialog is open until onClose. */
    group?: ContactGroup;
    onClose?: () => void;
    /** Another "new" button on the page (the empty table's): only the
     * heading's answers the shortcut and ?new=1. */
    second?: boolean;
}) {
    const t = useT();
    const [creating, setCreating] = useState(false);
    const open = !!group || creating;
    const setOpen = (o: boolean) =>
        group ? !o && onClose?.() : setCreating(o);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {!group && !second && <OpenFromQuery open={setCreating} />}
            {!group && (
                <DialogTrigger asChild>
                    <Button shortcut={second ? undefined : 'n'}>
                        <FolderPlus /> {t('contacts.groups.new')}
                    </Button>
                </DialogTrigger>
            )}
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {group
                            ? t('contacts.groups.edit')
                            : t('contacts.groups.new')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('contacts.groups.dialogHint')}
                    </DialogDescription>
                </DialogHeader>
                {open && (
                    <GroupForm group={group} onDone={() => setOpen(false)} />
                )}
            </DialogContent>
        </Dialog>
    );
}

function GroupForm({
    group,
    onDone,
}: {
    group?: ContactGroup;
    onDone: () => void;
}) {
    const t = useT();
    const [state, action, pending] = useActionState<
        ActionResult<ContactGroup> | null,
        FormData
    >(saveGroupAction.bind(null, group?.id ?? null), null);
    const submit = useSubmit(action);
    useEffect(() => {
        if (state?.ok) onDone();
    }, [state, onDone]);
    const descError = fieldError(state, 'description');
    return (
        <form onSubmit={submit} noValidate className="space-y-4">
            <FormStatus state={state?.ok ? null : state} />
            <FieldGroup>
                <TextField
                    label={t('contacts.fields.name')}
                    name="name"
                    required
                    autoFocus
                    defaultValue={group?.name}
                    error={fieldError(state, 'name')}
                />
                <Field data-invalid={descError ? true : undefined}>
                    <FieldLabel htmlFor="group-description">
                        {t('contacts.fields.description')}
                    </FieldLabel>
                    <Textarea
                        id="group-description"
                        name="description"
                        rows={2}
                        maxLength={500}
                        defaultValue={group?.description}
                        aria-invalid={descError ? true : undefined}
                    />
                    {descError && (
                        <p role="alert" className="text-sm text-destructive">
                            {descError}
                        </p>
                    )}
                </Field>
            </FieldGroup>
            <FormButtons pending={pending}>
                {group
                    ? t('contacts.groups.save')
                    : t('contacts.groups.create')}
            </FormButtons>
        </form>
    );
}

export function GroupTable({
    groups,
    canManage,
}: {
    groups: ContactGroup[];
    canManage: boolean;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const ask = useConfirm();
    const [editing, setEditing] = useState<ContactGroup | null>(null);
    const menu = (g: ContactGroup): MenuGroup[] => [
        [
            {
                id: 'open',
                label: t('contacts.bulk.open'),
                icon: ExternalLink,
                run: () => router.push(`/contacts/groups/${g.id}`),
            },
            {
                id: 'contacts',
                label: t('contacts.segments.show'),
                icon: UsersRound,
                run: () => router.push(`/contacts?group_id=${g.id}`),
            },
        ],
        canManage
            ? [
                  {
                      id: 'edit',
                      label: t('common.edit'),
                      icon: Pencil,
                      run: () => setEditing(g),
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
                                  title: t('contacts.groups.deleteTitle', {
                                      name: g.name,
                                  }),
                                  description: t('contacts.groups.deleteBody'),
                                  confirmLabel: t(
                                      'contacts.groups.deleteConfirm',
                                  ),
                              })
                          )
                              notify(await deleteGroupAction(g.id));
                      },
                  },
              ]
            : [],
    ];
    return (
        <>
            {editing && (
                <GroupDialog group={editing} onClose={() => setEditing(null)} />
            )}
            <ClientDataTable
                rows={groups}
                rowId={(g) => g.id}
                storageKey="groups"
                initialSort="name"
                searchText={(g) => `${g.name} ${g.description}`}
                searchPlaceholder={t('table.search')}
                empty={
                    <TableEmpty
                        icon={UsersRound}
                        title={t('contacts.groups.empty')}
                        hint={
                            canManage
                                ? t('contacts.groups.emptyHintManage')
                                : t('contacts.groups.emptyHint')
                        }
                    >
                        {canManage && <GroupDialog second />}
                    </TableEmpty>
                }
                columns={[
                    {
                        id: 'name',
                        header: t('contacts.fields.name'),
                        hideable: false,
                        sortValue: (g) => g.name,
                        cell: (g) => (
                            <div className="min-w-0">
                                <Link
                                    href={`/contacts/groups/${g.id}`}
                                    title={g.name}
                                    className="block max-w-52 truncate font-medium hover:underline lg:max-w-md"
                                >
                                    {g.name}
                                </Link>
                                {g.description && (
                                    <div className="max-w-52 truncate text-xs text-muted-foreground lg:max-w-md">
                                        {g.description}
                                    </div>
                                )}
                            </div>
                        ),
                    },
                    {
                        id: 'members',
                        header: t('contacts.groups.members'),
                        className: 'text-right',
                        sortValue: (g) => g.member_count,
                        cell: (g) => (
                            <Link
                                href={`/contacts?group_id=${g.id}`}
                                className="tabular-nums hover:underline"
                                aria-label={t('contacts.groups.showMembers', {
                                    count: g.member_count,
                                    name: g.name,
                                })}
                            >
                                {fmt(g.member_count)}
                            </Link>
                        ),
                    },
                    {
                        id: 'created',
                        header: t('contacts.groups.created'),
                        sortValue: (g) => g.created_at,
                        cell: (g) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {formatDateTime(g.created_at)}
                            </span>
                        ),
                    },
                ]}
                rowActions={(g) => (
                    <RowActions name={g.name} groups={menu(g)} />
                )}
                rowMenu={menu}
                rowLabel={(g) => g.name}
                onRowClick={(g) => router.push(`/contacts/groups/${g.id}`)}
            />
        </>
    );
}
