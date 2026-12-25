'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
    BellOff,
    BellRing,
    Ellipsis,
    ExternalLink,
    Mail,
    Merge,
    Phone,
    FolderMinus,
    FolderPlus,
    Tag as TagIcon,
    TagsIcon,
    Trash2,
    UserX,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import {
    DataTable,
    selectionCount,
    type Column,
    type Selection,
} from '@/components/data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TableEmpty } from '@/components/table-empty';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { useT } from '@/i18n/client';
import type { Contact, Schemas } from '@/lib/types';
import type { MenuGroup } from '@/components/context-menu';
import { bulkContactsAction, saveGroupAction, type BulkBody } from './actions';
import { CONSENT_CATEGORIES } from '@/lib/consent';
import {
    contactBulkFilter,
    type ContactFilterState,
} from '@/lib/contact-filters';
import { contactAddress, contactLabel } from '@/lib/contact-label';
import { ContactAvatar } from '../inbox/contact-avatar';
import {
    BulkConsentDialog,
    KeptContactsDialog,
    type KeptContacts,
} from './bulk-consent-dialog';
import { ContactFilters } from './contacts-client';
import { MergePairDialog } from './merge-dialog';
import { RowActions } from './row-actions';
import { ConsentBadge, ReachabilityBadges } from './consent-badges';
import { contactName } from './shared';
import { TagChip } from './tag-chip';
import { HelpLink } from '@/components/help-link';

type Option = { id: string; name: string };
type Filters = ContactFilterState;

/** The selection as the bulk API expects it. */
function target(
    sel: Selection,
    filters: Filters,
): Pick<BulkBody, 'ids' | 'filter' | 'exclude_ids'> {
    if (sel.mode === 'ids') return { ids: sel.ids };
    return {
        filter: contactBulkFilter(filters),
        ...(sel.exclude.length ? { exclude_ids: sel.exclude } : {}),
    };
}

export function ContactsTable({
    contacts,
    total,
    page,
    pageSize,
    sort,
    filters,
    tags,
    groups,
    segments,
    canUpdate,
    canDelete,
    filtered,
}: {
    contacts: Contact[];
    total: number;
    page: number;
    pageSize: number;
    sort: string;
    filters: Filters;
    tags: Option[];
    groups: Option[];
    segments: Option[];
    canUpdate: boolean;
    canDelete: boolean;
    filtered: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const [kept, setKept] = useState<KeptContacts | null>(null);
    const list = useRef<HTMLDivElement>(null);
    // The bar goes with the selection and takes the focus along: the list's
    // first control gets it, unless something else has it by then.
    const focusList = () =>
        setTimeout(() => {
            if (document.activeElement === document.body)
                list.current
                    ?.querySelector<HTMLElement>('thead [role="checkbox"]')
                    ?.focus();
        }, 100);

    const columns: Column<Contact>[] = [
        {
            id: 'name',
            header: t('contacts.fields.name'),
            hideable: false,
            sort: { asc: 'name_asc', desc: 'name_desc' },
            cell: (c) => (
                <div
                    className="flex min-w-0 items-center gap-3"
                    data-testid="contact-row-name"
                >
                    <ContactAvatar
                        id={c.id}
                        name={contactLabel(t, c)}
                        className="size-8"
                    />
                    <div className="max-w-52 min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                            <Link
                                href={`/contacts/${c.id}`}
                                title={contactName(t, c)}
                                className="block truncate font-medium hover:underline"
                            >
                                {contactName(t, c)}
                            </Link>
                            {(c.profile_status === 'collecting' ||
                                c.profile_status === 'complete') && (
                                <Badge
                                    variant="secondary"
                                    title={t('contacts.filters.aiProfile')}
                                    data-testid="contact-ai-badge"
                                >
                                    {t('contacts.aiProfile.aiBadge')}
                                </Badge>
                            )}
                        </div>
                        {/* On a phone the number and the marketing permission
                            have no column of their own. */}
                        <div className="space-y-1 md:hidden">
                            <div className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                                {contactAddress(c)}
                            </div>
                            <ConsentBadge
                                category="marketing"
                                status={c.consent.marketing.status}
                            />
                        </div>
                        {c.email && (
                            <div className="truncate text-xs text-muted-foreground">
                                {c.email}
                            </div>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'phone',
            header: t('contacts.table.phone'),
            className: 'max-md:hidden',
            cell: (c) => (
                <span className="font-mono text-sm">{contactAddress(c)}</span>
            ),
        },
        {
            id: 'tags',
            header: t('contacts.fields.tags'),
            cell: (c) => (
                <div className="flex max-w-xs flex-wrap gap-1">
                    {c.tags.map((tag) => (
                        <TagChip
                            key={tag.id}
                            name={tag.name}
                            color={tag.color}
                        />
                    ))}
                </div>
            ),
        },
        {
            id: 'consent',
            header: t('contacts.consent.label'),
            className: 'max-md:hidden',
            cell: (c) => (
                <div
                    className="flex max-w-xs flex-wrap gap-1"
                    data-testid="contact-consent"
                >
                    {CONSENT_CATEGORIES.map((k) => (
                        <ConsentBadge
                            key={k}
                            category={k}
                            status={c.consent[k].status}
                            compact
                        />
                    ))}
                    <ReachabilityBadges consent={c.consent} />
                </div>
            ),
        },
        {
            id: 'last_message',
            header: t('contacts.bulk.lastMessage'),
            sort: { asc: 'last_message', desc: 'last_message' },
            cell: (c) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {formatDateTime(c.last_inbound_at)}
                </span>
            ),
        },
        {
            id: 'source',
            header: t('contacts.bulk.source'),
            defaultHidden: true,
            cell: (c) => (
                <Badge variant="outline">
                    {t(`contacts.detail.sources.${c.source}`)}
                </Badge>
            ),
        },
        {
            id: 'added',
            header: t('contacts.table.added'),
            sort: { asc: 'oldest', desc: 'newest' },
            cell: (c) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {formatDateTime(c.created_at)}
                </span>
            ),
        },
    ];

    const menu = (c: Contact): MenuGroup[] => [
        [
            {
                id: 'open',
                label: t('contacts.bulk.open'),
                icon: ExternalLink,
                run: () => router.push(`/contacts/${c.id}`),
            },
            ...(c.phone
                ? [
                      {
                          id: 'phone',
                          label: t('contextMenu.copyPhone'),
                          icon: Phone,
                          run: () =>
                              void navigator.clipboard
                                  .writeText(c.phone)
                                  .then(() =>
                                      toast.success(t('contextMenu.copied')),
                                  ),
                      },
                  ]
                : []),
            ...(c.email
                ? [
                      {
                          id: 'email',
                          label: t('contextMenu.copyEmail'),
                          icon: Mail,
                          run: () =>
                              void navigator.clipboard
                                  .writeText(c.email!)
                                  .then(() =>
                                      toast.success(t('contextMenu.copied')),
                                  ),
                      },
                  ]
                : []),
        ],
    ];

    return (
        <div ref={list} className="contents">
            {kept && (
                <KeptContactsDialog
                    kept={kept}
                    onClose={() => {
                        setKept(null);
                        focusList();
                    }}
                />
            )}
            <DataTable
                storageKey="contacts"
                rowTestId="contact-row"
                rowMenu={menu}
                rowLabel={(c) => contactLabel(t, c)}
                rows={contacts}
                rowId={(c) => c.id}
                columns={columns}
                total={total}
                page={page}
                pageSize={pageSize}
                sort={sort}
                selectable={canUpdate || canDelete}
                onRowClick={(c) => router.push(`/contacts/${c.id}`)}
                rowActions={(c) => (
                    <RowActions name={contactLabel(t, c)} groups={menu(c)} />
                )}
                toolbar={
                    // Nothing to filter before the first contact.
                    (filtered || total > 0) && (
                        <ContactFilters
                            filters={filters}
                            tags={tags}
                            groups={groups}
                            segments={segments}
                        />
                    )
                }
                filtered={filtered}
                onClearFilters={() => router.push('/contacts')}
                empty={
                    <TableEmpty
                        icon={UserX}
                        title={t('contacts.table.empty')}
                        hint={t('contacts.table.emptyHint')}
                    >
                        <HelpLink article="contacts-and-import" />
                    </TableEmpty>
                }
                bulkActions={(sel, clear) => (
                    <BulkBar
                        selection={sel}
                        clear={clear}
                        filters={filters}
                        tags={tags}
                        groups={groups}
                        canUpdate={canUpdate}
                        canDelete={canDelete}
                        onKept={setKept}
                        onDone={focusList}
                    />
                )}
            />
        </div>
    );
}

function BulkBar({
    selection,
    clear,
    filters,
    tags,
    groups,
    canUpdate,
    canDelete,
    onKept,
    onDone,
}: {
    selection: Selection;
    clear: () => void;
    filters: Filters;
    tags: Option[];
    groups: Option[];
    canUpdate: boolean;
    canDelete: boolean;
    /** The bar goes with the selection, so the table shows who was left. */
    onKept: (kept: KeptContacts) => void;
    /** An action went through and the bar closes. */
    onDone: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [busy, start] = useTransition();
    const count = selectionCount(selection);
    const pair = selection.mode === 'ids' && count === 2;
    const [consent, setConsent] = useState<'opt_in' | 'opt_out' | null>(null);
    const [merging, setMerging] = useState(false);

    type Action = Omit<BulkBody, 'ids' | 'filter' | 'exclude_ids'>;
    /** rest says what became of the others, when there are any. */
    const send = async (
        body: Action,
        done: (affected: number) => string,
        rest?: (r: Schemas['ContactBulkResult']) => string | false,
    ) => {
        const r = await bulkContactsAction({
            ...body,
            ...target(selection, filters),
        });
        if (!r.ok) {
            toast.error(r.message);
            return;
        }
        const named = r.data.skipped_contacts ?? [];
        if (named.length > 0)
            onKept({
                total: r.data.skipped_opted_out ?? named.length,
                contacts: named,
            });
        // Who was left alone is named in a dialog, not said twice.
        const others = named.length === 0 && rest?.(r.data);
        if (r.data.affected === 0) {
            if (named.length === 0)
                toast.info(others || t('table.bulkNothing'));
        } else
            toast.success(
                [done(r.data.affected), others].filter(Boolean).join(' '),
            );
        clear();
        onDone();
        router.refresh();
    };
    const run = (...args: Parameters<typeof send>) =>
        start(() => send(...args));

    const addToGroup = (id: string, name: string) =>
        send(
            { action: 'add_to_group', group_id: id },
            (n) => t('contacts.table.addedToGroup', { count: n, group: name }),
            (r) =>
                r.matched > r.affected &&
                t('contacts.table.alreadyMembers', {
                    count: r.matched - r.affected,
                }),
        );

    const nameOf = (list: Option[], id: string) =>
        list.find((o) => o.id === id)?.name ?? '';

    return (
        <div className="flex flex-wrap items-center gap-1">
            {canUpdate && (
                <>
                    <PickPopover
                        icon={<TagIcon />}
                        label={t('contacts.bulk.addTag')}
                        fieldLabel={t('contacts.bulk.tag')}
                        options={tags}
                        createLabel={t('contacts.bulk.newTag')}
                        createMax={60}
                        busy={busy}
                        onApply={(v, created) =>
                            run(
                                created
                                    ? { action: 'add_tag', tag_name: v }
                                    : { action: 'add_tag', tag_id: v },
                                (n) =>
                                    t('contacts.bulk.tagged', {
                                        count: n,
                                        tag: created ? v : nameOf(tags, v),
                                    }),
                                (r) =>
                                    r.matched > r.affected &&
                                    t('contacts.bulk.alreadyTagged', {
                                        count: r.matched - r.affected,
                                    }),
                            )
                        }
                    />
                    <PickPopover
                        icon={<FolderPlus />}
                        label={t('contacts.bulk.addToGroup')}
                        fieldLabel={t('contacts.bulk.group')}
                        options={groups}
                        createLabel={t('contacts.bulk.newGroup')}
                        createMax={120}
                        busy={busy}
                        onApply={(v, created) =>
                            start(async () => {
                                if (!created) {
                                    await addToGroup(v, nameOf(groups, v));
                                    return;
                                }
                                const form = new FormData();
                                form.set('name', v);
                                const g = await saveGroupAction(
                                    null,
                                    null,
                                    form,
                                );
                                if (g.ok) await addToGroup(g.data.id, v);
                                else
                                    toast.error(
                                        g.fieldErrors?.name ?? g.message,
                                    );
                            })
                        }
                    />
                </>
            )}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" disabled={busy}>
                        <Ellipsis />
                        {t('contacts.bulk.more')}
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" className="w-56">
                    {canUpdate && (
                        <>
                            <RemoveMenuItem
                                icon={<TagsIcon />}
                                label={t('contacts.bulk.removeTag')}
                                fieldLabel={t('contacts.bulk.tag')}
                                options={tags}
                                onApply={(v) =>
                                    run(
                                        { action: 'remove_tag', tag_id: v },
                                        (n) =>
                                            t('contacts.bulk.untagged', {
                                                count: n,
                                                tag: nameOf(tags, v),
                                            }),
                                    )
                                }
                            />
                            <RemoveMenuItem
                                icon={<FolderMinus />}
                                label={t('contacts.bulk.removeFromGroup')}
                                fieldLabel={t('contacts.bulk.group')}
                                options={groups}
                                onApply={(v) =>
                                    run(
                                        {
                                            action: 'remove_from_group',
                                            group_id: v,
                                        },
                                        (n) =>
                                            t(
                                                'contacts.bulk.removedFromGroup',
                                                {
                                                    count: n,
                                                    group: nameOf(groups, v),
                                                },
                                            ),
                                    )
                                }
                            />
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onSelect={() => setConsent('opt_in')}
                            >
                                <BellRing />
                                {t('contacts.bulk.optIn')}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() => setConsent('opt_out')}
                            >
                                <BellOff />
                                {t('contacts.bulk.optOut')}
                            </DropdownMenuItem>
                            {canDelete && (
                                <DropdownMenuItem
                                    disabled={!pair}
                                    onSelect={() => setMerging(true)}
                                >
                                    <Merge />
                                    {t(
                                        pair
                                            ? 'contacts.conflicts.merge'
                                            : 'contacts.bulk.mergeTwo',
                                    )}
                                </DropdownMenuItem>
                            )}
                        </>
                    )}
                    {canDelete && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                variant="destructive"
                                onSelect={async () => {
                                    if (
                                        await ask({
                                            destructive: true,
                                            title: t(
                                                'contacts.bulk.deleteTitle',
                                                { count },
                                            ),
                                            description: t(
                                                'contacts.bulk.deleteBody',
                                            ),
                                            confirmLabel: t(
                                                'contacts.bulk.delete',
                                            ),
                                        })
                                    )
                                        run({ action: 'delete' }, (n) =>
                                            t('contacts.bulk.deleted', {
                                                count: n,
                                            }),
                                        );
                                }}
                            >
                                <Trash2 />
                                {t('contacts.bulk.delete')}
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            {consent && (
                <BulkConsentDialog
                    action={consent}
                    count={count}
                    onClose={() => setConsent(null)}
                    onSubmit={(note) =>
                        run(
                            {
                                action: consent,
                                category:
                                    consent === 'opt_in' ? 'marketing' : 'all',
                                note: note || undefined,
                            },
                            (n) =>
                                t(
                                    consent === 'opt_in'
                                        ? 'contacts.bulk.optedIn'
                                        : 'contacts.bulk.optedOut',
                                    { count: n },
                                ),
                            (r) =>
                                !!r.skipped_opted_out &&
                                t('contacts.bulk.keptRefusal', {
                                    count: r.skipped_opted_out,
                                }),
                        )
                    }
                />
            )}
            {merging && selection.mode === 'ids' && (
                <MergePairDialog
                    ids={selection.ids as [string, string]}
                    onClose={(merged) => {
                        setMerging(false);
                        if (!merged) return;
                        clear();
                        onDone();
                    }}
                />
            )}
        </div>
    );
}

/** A bar button that opens a picker (tag or group) and applies it. */
function PickPopover({
    icon,
    label,
    fieldLabel,
    options,
    createLabel,
    createMax,
    busy,
    onApply,
}: {
    icon: React.ReactNode;
    label: string;
    fieldLabel: string;
    options: Option[];
    /** The name of the field that creates a new one. */
    createLabel: string;
    /** How long its name may be. */
    createMax: number;
    busy: boolean;
    onApply: (value: string, created: boolean) => void;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [value, setValue] = useState('');
    const [typed, setTyped] = useState('');
    const created = !value && typed.trim().length > 0;
    const long = typed.trim().length > createMax;
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" disabled={busy}>
                    {icon}
                    {label}
                </Button>
            </PopoverTrigger>
            <PopoverContent
                side="top"
                align="start"
                aria-label={label}
                className="w-72 space-y-3"
            >
                <p className="text-sm font-medium">{label}</p>
                <Combobox
                    aria-label={fieldLabel}
                    options={options.map((o) => ({
                        value: o.id,
                        label: o.name,
                    }))}
                    value={value}
                    onValueChange={(v) => {
                        setValue(v);
                        setTyped('');
                    }}
                    placeholder={fieldLabel}
                    searchPlaceholder={t('common.searchPlaceholder')}
                    emptyText={t('common.noResults')}
                />
                <Input
                    aria-label={createLabel}
                    value={typed}
                    onChange={(e) => {
                        setTyped(e.target.value);
                        setValue('');
                    }}
                    aria-invalid={long || undefined}
                    placeholder={createLabel}
                />
                {long && (
                    <p role="alert" className="text-sm text-destructive">
                        {t('contacts.segments.problems.tooLong', {
                            max: createMax,
                        })}
                    </p>
                )}
                <Button
                    className="w-full truncate"
                    size="sm"
                    disabled={busy || long || (!value && !created)}
                    onClick={() => {
                        onApply(created ? typed.trim() : value, created);
                        setOpen(false);
                        setValue('');
                        setTyped('');
                    }}
                >
                    {created
                        ? t('contacts.bulk.createTag', { name: typed.trim() })
                        : t('contacts.bulk.apply')}
                </Button>
            </PopoverContent>
        </Popover>
    );
}

/** A menu entry that asks which tag or group to remove. */
function RemoveMenuItem({
    icon,
    label,
    fieldLabel,
    options,
    onApply,
}: {
    icon: React.ReactNode;
    label: string;
    fieldLabel: string;
    options: Option[];
    onApply: (value: string) => void;
}) {
    const t = useT();
    const [value, setValue] = useState('');
    return (
        <div className="space-y-2 px-2 py-1.5">
            <p className="flex items-center gap-2 text-sm [&_svg]:size-4 [&_svg]:text-muted-foreground">
                {icon}
                {label}
            </p>
            <div className="flex gap-1.5">
                <Combobox
                    aria-label={fieldLabel}
                    options={options.map((o) => ({
                        value: o.id,
                        label: o.name,
                    }))}
                    value={value}
                    onValueChange={setValue}
                    placeholder={fieldLabel}
                    searchPlaceholder={t('common.searchPlaceholder')}
                    emptyText={t('common.noResults')}
                    className="h-7"
                />
                <Button
                    size="sm"
                    variant="secondary"
                    disabled={!value}
                    onClick={() => onApply(value)}
                >
                    {t('contacts.bulk.apply')}
                </Button>
            </div>
        </div>
    );
}
