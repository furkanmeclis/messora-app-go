'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState, useTransition } from 'react';
import {
    ExternalLink,
    Merge,
    Pencil,
    Plus,
    Tags,
    Trash2,
    UsersRound,
} from 'lucide-react';
import { FormStatus, TextField, fieldError } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Spinner } from '@/components/ui/spinner';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field';
import { cn } from '@/lib/utils';
import { Segmented } from '@/components/ui/segmented';
import { useNumbers, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { ActionResult, Tag } from '@/lib/types';
import { deleteTagAction, mergeTagAction, saveTagAction } from '../actions';
import { FormButtons } from '../form-buttons';
import { RowActions } from '../row-actions';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import type { MenuGroup } from '@/components/context-menu';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { fold } from '@/i18n/text';
import { TAG_COLORS, TagChip } from '../tag-chip';
import { useSubmit } from '../use-submit';
import { useRouter } from 'next/navigation';
import { ClientDataTable } from '@/components/client-data-table';
import { TableEmpty } from '@/components/table-empty';

export function TagDialog({
    tag,
    tags = [],
    onClose,
    second = false,
}: {
    /** The tag to edit: the dialog is open until onClose. */
    tag?: Tag;
    /** Every tag, to merge with one that has the new name already. */
    tags?: Tag[];
    onClose?: () => void;
    /** Another "new" button on the page (the empty table's): only the
     * heading's answers the shortcut. */
    second?: boolean;
}) {
    const t = useT();
    const [creating, setCreating] = useState(false);
    const open = !!tag || creating;
    const setOpen = (o: boolean) => (tag ? !o && onClose?.() : setCreating(o));
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {!tag && (
                <DialogTrigger asChild>
                    <Button shortcut={second ? undefined : 'n'}>
                        <Plus /> {t('contacts.tags.new')}
                    </Button>
                </DialogTrigger>
            )}
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {tag ? t('contacts.tags.edit') : t('contacts.tags.new')}
                    </DialogTitle>
                    <DialogDescription>
                        {tag
                            ? t('contacts.tags.renameHint')
                            : t('contacts.tags.createHint')}
                    </DialogDescription>
                </DialogHeader>
                {open && (
                    <TagForm
                        tag={tag}
                        tags={tags}
                        onDone={() => setOpen(false)}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

/** The new name belongs to another tag: offer to make them one. */
function MergeOffer({
    tag,
    into,
    onDone,
}: {
    tag: Tag;
    into: Tag;
    onDone: () => void;
}) {
    const t = useT();
    const { number } = useNumbers();
    const [pending, start] = useTransition();
    return (
        <Alert>
            <Merge />
            <AlertDescription className="space-y-2 wrap-anywhere">
                <p role="alert">
                    {t('contacts.tags.mergeOffer', {
                        count: tag.contact_count,
                        formatted: number(tag.contact_count),
                        name: tag.name,
                        into: into.name,
                    })}
                </p>
                <Button
                    type="button"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                        start(async () => {
                            if (notify(await mergeTagAction(tag.id, into.id)))
                                onDone();
                        })
                    }
                >
                    {pending && <Spinner />}
                    {t('contacts.tags.merge', { name: into.name })}
                </Button>
            </AlertDescription>
        </Alert>
    );
}

function TagForm({
    tag,
    tags,
    onDone,
}: {
    tag?: Tag;
    tags: Tag[];
    onDone: () => void;
}) {
    const t = useT();
    const [state, action, pending] = useActionState<
        ActionResult<Tag> | null,
        FormData
    >(saveTagAction.bind(null, tag?.id ?? null), null);
    const [color, setColor] = useState(
        tag && tag.color in TAG_COLORS ? tag.color : 'gray',
    );
    const [name, setName] = useState(tag?.name ?? '');
    const [sent, setSent] = useState('');
    const submit = useSubmit((form) => {
        if (existing) return;
        setSent(name);
        action(form);
    });
    const same = (typed: string) =>
        tags.find(
            (x) => x.id !== tag?.id && fold(x.name) === fold(typed.trim()),
        );
    const taken =
        tag && state && !state.ok && state.code === 'TAG_EXISTS'
            ? same(sent)
            : undefined;
    // The API would hand back the tag there is, as if it were new.
    const existing = tag ? undefined : same(name);
    useEffect(() => {
        if (state?.ok) onDone();
    }, [state, onDone]);
    const colorError = fieldError(state, 'color');
    return (
        <form onSubmit={submit} noValidate className="space-y-4">
            {taken && tag ? (
                <MergeOffer tag={tag} into={taken} onDone={onDone} />
            ) : (
                <FormStatus state={state?.ok ? null : state} />
            )}
            <FieldGroup>
                <TextField
                    label={t('contacts.fields.name')}
                    name="name"
                    required
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    error={
                        existing
                            ? t('contacts.tags.exists', { name: existing.name })
                            : fieldError(state, 'name')
                    }
                />
                <FieldSet>
                    <FieldLegend variant="label">
                        {t('contacts.tags.colour')}
                    </FieldLegend>
                    <Segmented
                        name="color"
                        aria-label={t('contacts.tags.colour')}
                        value={color}
                        onValueChange={setColor}
                        options={Object.entries(TAG_COLORS).map(
                            ([name, cls]) => ({
                                value: name,
                                label: t(
                                    `contacts.tags.colors.${name}` as MessageKey,
                                ),
                                icon: (
                                    <span
                                        aria-hidden
                                        className={cn(
                                            'size-3 rounded-full',
                                            cls,
                                        )}
                                    />
                                ),
                            }),
                        )}
                    />
                    {colorError && (
                        <p role="alert" className="text-sm text-destructive">
                            {colorError}
                        </p>
                    )}
                </FieldSet>
            </FieldGroup>
            <FormButtons pending={pending} disabled={!!existing}>
                {tag ? t('contacts.tags.save') : t('contacts.tags.create')}
            </FormButtons>
        </form>
    );
}

/** From the row menu: pick the tag that takes this one's contacts. */
function MergeTagDialog({
    tag,
    tags,
    onClose,
}: {
    tag: Tag;
    tags: Tag[];
    onClose: () => void;
}) {
    const t = useT();
    const { number } = useNumbers();
    const [intoId, setIntoId] = useState('');
    const [pending, start] = useTransition();
    const into = tags.find((x) => x.id === intoId);
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('contacts.tags.mergeWith')}</DialogTitle>
                    <DialogDescription className="wrap-anywhere">
                        {t('contacts.tags.mergeHint', { name: tag.name })}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!into) return;
                        start(async () => {
                            if (notify(await mergeTagAction(tag.id, into.id)))
                                onClose();
                        });
                    }}
                >
                    <Combobox
                        aria-label={t('contacts.tags.mergePick')}
                        options={tags
                            .filter((x) => x.id !== tag.id)
                            .map((x) => ({ value: x.id, label: x.name }))}
                        value={intoId}
                        onValueChange={setIntoId}
                        placeholder={t('contacts.tags.mergePick')}
                        searchPlaceholder={t('common.searchPlaceholder')}
                        emptyText={t('common.noResults')}
                    />
                    {into && (
                        <Alert>
                            <Merge />
                            <AlertDescription className="wrap-anywhere">
                                {t('contacts.tags.mergeResult', {
                                    count: tag.contact_count,
                                    formatted: number(tag.contact_count),
                                    name: tag.name,
                                    into: into.name,
                                })}
                            </AlertDescription>
                        </Alert>
                    )}
                    <FormButtons pending={pending} disabled={!into}>
                        {t('contacts.conflicts.merge')}
                    </FormButtons>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function TagTable({
    tags,
    canManage,
}: {
    tags: Tag[];
    canManage: boolean;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    const router = useRouter();
    const ask = useConfirm();
    const [editing, setEditing] = useState<Tag | null>(null);
    const [merging, setMerging] = useState<Tag | null>(null);
    const menu = (tag: Tag): MenuGroup[] => [
        [
            {
                id: 'open',
                label: t('contacts.bulk.open'),
                icon: ExternalLink,
                run: () => router.push(`/contacts/tags/${tag.id}`),
            },
            {
                id: 'contacts',
                label: t('contacts.segments.show'),
                icon: UsersRound,
                run: () => router.push(`/contacts?tag_id=${tag.id}`),
            },
        ],
        canManage
            ? [
                  {
                      id: 'edit',
                      label: t('common.edit'),
                      icon: Pencil,
                      run: () => setEditing(tag),
                  },
                  ...(tags.length > 1
                      ? [
                            {
                                id: 'merge',
                                label: t('contacts.tags.mergeWith'),
                                icon: Merge,
                                run: () => setMerging(tag),
                            },
                        ]
                      : []),
                  {
                      id: 'delete',
                      label: t('common.delete'),
                      icon: Trash2,
                      danger: true,
                      run: async () => {
                          if (
                              await ask({
                                  destructive: true,
                                  title: t('contacts.tags.deleteTitle', {
                                      name: tag.name,
                                  }),
                                  description: t('contacts.tags.deleteBody', {
                                      count: tag.contact_count,
                                      formatted: fmt(tag.contact_count),
                                  }),
                                  confirmLabel: t(
                                      'contacts.tags.deleteConfirm',
                                  ),
                              })
                          )
                              notify(await deleteTagAction(tag.id));
                      },
                  },
              ]
            : [],
    ];
    return (
        <>
            {editing && (
                <TagDialog
                    tag={editing}
                    tags={tags}
                    onClose={() => setEditing(null)}
                />
            )}
            {merging && (
                <MergeTagDialog
                    tag={merging}
                    tags={tags}
                    onClose={() => setMerging(null)}
                />
            )}
            <ClientDataTable
                rows={tags}
                rowId={(tag) => tag.id}
                storageKey="tags"
                initialSort="name"
                searchText={(tag) => tag.name}
                searchPlaceholder={t('table.search')}
                empty={
                    <TableEmpty
                        icon={Tags}
                        title={t('contacts.tags.empty')}
                        hint={t('contacts.tags.emptyHint')}
                    >
                        {canManage && <TagDialog second tags={tags} />}
                    </TableEmpty>
                }
                columns={[
                    {
                        id: 'name',
                        header: t('contacts.filters.tag'),
                        hideable: false,
                        sortValue: (tag) => tag.name,
                        cell: (tag) => (
                            <Link
                                href={`/contacts/tags/${tag.id}`}
                                className="inline-flex max-w-full rounded-full outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <TagChip name={tag.name} color={tag.color} />
                            </Link>
                        ),
                    },
                    {
                        id: 'contacts',
                        header: t('contacts.title'),
                        className: 'text-right',
                        sortValue: (tag) => tag.contact_count,
                        cell: (tag) => (
                            <Link
                                href={`/contacts?tag_id=${tag.id}`}
                                className="tabular-nums hover:underline"
                                aria-label={t('contacts.tags.showContacts', {
                                    count: tag.contact_count,
                                    name: tag.name,
                                })}
                            >
                                {fmt(tag.contact_count)}
                            </Link>
                        ),
                    },
                ]}
                rowActions={(tag) => (
                    <RowActions name={tag.name} groups={menu(tag)} />
                )}
                rowMenu={menu}
                rowLabel={(tag) => tag.name}
                onRowClick={(tag) => router.push(`/contacts/tags/${tag.id}`)}
            />
        </>
    );
}
