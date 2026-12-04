'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    Copy,
    Download,
    FileUp,
    FolderInput,
    LayoutGrid,
    List,
    Lock,
    MoreHorizontal,
    Pencil,
    Search,
    Trash2,
    Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import {
    AssetThumb,
    KIND_ICON,
    resetLibrarySummary,
    uploadToLibrary,
} from '@/components/media-library/shared';
import { notify } from '@/components/notify';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import {
    matchesFilter,
    parseTags,
    type AssetKind,
    type LibraryFilter,
} from '@/lib/media-library';
import { formatBytes, usagePercent } from '@/lib/plan';
import type {
    MediaAsset,
    MediaAssetDetail,
    MediaLibrarySummary,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    assetLinkAction,
    deleteAssetAction,
    getAssetAction,
    listLibraryAction,
    saveLibrarySettingsAction,
    updateAssetAction,
} from './actions';
import { HelpLink } from '@/components/help-link';

const ALL = '__all';
const KINDS: AssetKind[] = ['image', 'video', 'document', 'audio'];

export function LibraryClient({
    summary,
    assets: initial,
    next: initialNext,
    me,
    canUpload,
    canManage,
    openAsset,
    focusUpload,
}: {
    summary: MediaLibrarySummary;
    assets: MediaAsset[];
    next?: string;
    me: string;
    canUpload: boolean;
    canManage: boolean;
    /** A file to open at once (?asset=). */
    openAsset?: string;
    /** Focus the upload area (?upload=1). */
    focusUpload?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const [assets, setAssets] = useState(initial);
    const [next, setNext] = useState(initialNext);
    const [view, setView] = useState<'grid' | 'list'>('grid');
    const [filter, setFilter] = useState<LibraryFilter>({});
    const [open, setOpen] = useState<string | null>(openAsset ?? null);
    const [deleting, setDeleting] = useState<MediaAsset | null>(null);
    const [share, setShare] = useState(summary.settings.share_by_default);
    const [loadingMore, startMore] = useTransition();

    // Server updates (router.refresh) replace the list.
    const [seen, setSeen] = useState(initial);
    if (seen !== initial) {
        setSeen(initial);
        setAssets(initial);
        setNext(initialNext);
    }

    const owners = useMemo(() => {
        const m = new Map<string, string>();
        for (const a of assets) {
            if (a.owner_id) m.set(a.owner_id, a.owner_name ?? a.owner_id);
        }
        return [...m.entries()];
    }, [assets]);
    const shown = assets.filter((a) => matchesFilter(a, filter));
    const mayEdit = (a: MediaAsset) =>
        a.owner_id === me || (a.visibility === 'team' && canManage);

    const replace = (a: MediaAsset) =>
        setAssets((list) => list.map((x) => (x.id === a.id ? a : x)));
    const change = async (
        a: MediaAsset,
        body: Parameters<typeof updateAssetAction>[1],
    ) => {
        const r = await updateAssetAction(a.id, body);
        if (notify(r)) replace(r.data);
        return r.ok;
    };
    const copyLink = async (a: MediaAsset) => {
        const r = await assetLinkAction(a.id);
        if (!r.ok) {
            toast.error(r.message || t('library.link.failed'));
            return;
        }
        await navigator.clipboard.writeText(r.data.url).catch(() => undefined);
        toast.success(t('library.link.copied'));
    };
    const loadMore = () =>
        startMore(async () => {
            const r = await listLibraryAction({ cursor: next, limit: 200 });
            if (notify(r)) {
                setAssets((list) => [...list, ...r.data.assets]);
                setNext(r.data.next);
            }
        });

    const menu = (a: MediaAsset) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('library.actions.open')}
                    data-testid="asset-menu"
                    onClick={(e) => e.stopPropagation()}
                >
                    <MoreHorizontal />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                onClick={(e) => e.stopPropagation()}
            >
                <DropdownMenuItem onSelect={() => setOpen(a.id)}>
                    <Pencil /> {t('library.actions.open')}
                </DropdownMenuItem>
                {mayEdit(a) &&
                    (a.visibility === 'private' ? (
                        <DropdownMenuItem
                            onSelect={() =>
                                void change(a, { visibility: 'team' })
                            }
                        >
                            <Users /> {t('library.actions.share')}
                        </DropdownMenuItem>
                    ) : (
                        a.owner_id === me && (
                            <DropdownMenuItem
                                onSelect={() =>
                                    void change(a, { visibility: 'private' })
                                }
                            >
                                <Lock /> {t('library.actions.unshare')}
                            </DropdownMenuItem>
                        )
                    ))}
                <DropdownMenuItem onSelect={() => void copyLink(a)}>
                    <Copy /> {t('library.actions.copyLink')}
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <a href={`/bff/library/${a.id}?download=1`}>
                        <Download /> {t('library.actions.download')}
                    </a>
                </DropdownMenuItem>
                {mayEdit(a) && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setDeleting(a)}
                        >
                            <Trash2 /> {t('library.actions.delete')}
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );

    return (
        <div className="space-y-5">
            <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
                {canUpload ? (
                    <UploadZone
                        autoFocus={focusUpload}
                        share={share}
                        folders={summary.folders}
                        onDone={() => router.refresh()}
                    />
                ) : (
                    <div />
                )}
                <div className="space-y-4 rounded-xl border p-4">
                    <Usage summary={summary} />
                    {canManage && (
                        <div className="flex items-start justify-between gap-3 border-t pt-3">
                            <div>
                                <Label htmlFor="library-share-default">
                                    {t('library.settings.shareByDefault')}
                                </Label>
                                <p className="text-xs text-muted-foreground">
                                    {t('library.settings.shareByDefaultHint')}
                                </p>
                            </div>
                            <Switch
                                id="library-share-default"
                                checked={share}
                                data-testid="library-share-default"
                                onCheckedChange={async (v) => {
                                    setShare(v);
                                    const r =
                                        await saveLibrarySettingsAction(v);
                                    if (!notify(r)) setShare(!v);
                                    resetLibrarySummary();
                                }}
                            />
                        </div>
                    )}
                </div>
            </div>

            <Toolbar
                filter={filter}
                setFilter={setFilter}
                view={view}
                setView={setView}
                folders={summary.folders}
                tags={summary.tags}
                owners={owners}
                me={me}
            />

            {assets.length === 0 ? (
                <Empty className="border">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <FileUp />
                        </EmptyMedia>
                        <EmptyTitle>{t('library.empty.title')}</EmptyTitle>
                        <EmptyDescription>
                            {t('library.empty.description')}
                        </EmptyDescription>
                    </EmptyHeader>
                    <HelpLink article="media-library" />
                </Empty>
            ) : shown.length === 0 ? (
                <p className="rounded-xl border p-8 text-center text-sm text-muted-foreground">
                    {t('library.noMatch')}
                </p>
            ) : view === 'grid' ? (
                <div
                    className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
                    data-testid="library-grid"
                >
                    {shown.map((a) => (
                        <div
                            key={a.id}
                            role="button"
                            tabIndex={0}
                            data-testid="library-asset"
                            data-name={a.name}
                            onClick={() => setOpen(a.id)}
                            // Not for Enter on the card's menu.
                            onKeyDown={(e) =>
                                e.key === 'Enter' &&
                                e.target === e.currentTarget &&
                                setOpen(a.id)
                            }
                            className="group overflow-hidden rounded-xl border bg-card text-left transition hover:border-primary/60 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                            <AssetThumb
                                asset={a}
                                className="aspect-[4/3] w-full"
                            />
                            <div className="flex items-start gap-1 p-2">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">
                                        {a.name}
                                    </p>
                                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                        <VisibilityIcon v={a.visibility} />
                                        {t(`library.kinds.${a.kind}`)} ·{' '}
                                        {formatBytes(a.size_bytes, locale)}
                                    </p>
                                </div>
                                {menu(a)}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <AssetTable
                    rows={shown}
                    menu={menu}
                    onOpen={(a) => setOpen(a.id)}
                />
            )}
            {next && (
                <div className="flex justify-center">
                    <Button
                        variant="outline"
                        onClick={loadMore}
                        disabled={loadingMore}
                    >
                        {loadingMore && <Spinner />} {t('library.loadMore')}
                    </Button>
                </div>
            )}

            <DetailSheet
                id={open}
                onClose={() => setOpen(null)}
                mayEdit={mayEdit}
                me={me}
                folders={summary.folders}
                onSaved={replace}
                onCopyLink={copyLink}
                onDelete={(a) => setDeleting(a)}
            />
            <DeleteDialog
                asset={deleting}
                onClose={() => setDeleting(null)}
                onDeleted={(id) => {
                    setAssets((list) => list.filter((x) => x.id !== id));
                    setOpen(null);
                    router.refresh();
                }}
            />
        </div>
    );
}

function VisibilityIcon({ v }: { v: 'private' | 'team' }) {
    const t = useT();
    const Icon = v === 'team' ? Users : Lock;
    return (
        <Icon
            className="size-3 shrink-0"
            aria-label={t(`library.visibility.${v}`)}
        />
    );
}

function Usage({ summary: s }: { summary: MediaLibrarySummary }) {
    const t = useT();
    const locale = intlLocale(useLocale());
    const pct = s.storage_limit
        ? usagePercent(s.storage_used, s.storage_limit)
        : 0;
    return (
        <div className="space-y-2" data-testid="library-usage">
            <p className="text-sm font-medium">{t('library.usage.title')}</p>
            {s.storage_limit ? (
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                        className={cn(
                            'h-full rounded-full bg-primary',
                            pct >= 90 && 'bg-destructive',
                        )}
                        style={{ width: `${pct}%` }}
                    />
                </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
                {s.storage_limit
                    ? t('library.usage.workspace', {
                          used: formatBytes(s.storage_used, locale),
                          limit: formatBytes(s.storage_limit, locale),
                      })
                    : t('library.usage.unlimited', {
                          used: formatBytes(s.storage_used, locale),
                      })}
            </p>
            <p className="text-xs text-muted-foreground">
                {t('library.usage.library', {
                    size: formatBytes(s.library_bytes, locale),
                    count: s.assets,
                })}
            </p>
        </div>
    );
}

/** Drop or choose several files; each is uploaded to the library. */
function UploadZone({
    autoFocus,
    share: shareDefault,
    folders,
    onDone,
}: {
    autoFocus?: boolean;
    share: boolean;
    folders: string[];
    onDone: () => void;
}) {
    const t = useT();
    const input = useRef<HTMLInputElement>(null);
    const [over, setOver] = useState(false);
    const [share, setShare] = useState(shareDefault);
    const [folder, setFolder] = useState('');
    const [progress, setProgress] = useState<{
        done: number;
        total: number;
    } | null>(null);
    const upload = async (files: File[]) => {
        if (!files.length) return;
        setProgress({ done: 0, total: files.length });
        let ok = 0;
        for (const [i, f] of files.entries()) {
            const r = await uploadToLibrary(
                f,
                { save: true, share },
                { folder },
            );
            if (r.ok) {
                ok++;
                if (r.deduplicated) {
                    toast.info(
                        t('library.alreadyThere', { name: r.asset.name }),
                    );
                } else if (files.length === 1) {
                    toast.success(
                        t('library.uploadedOne', { name: r.asset.name }),
                    );
                }
            } else {
                toast.error(
                    t('library.uploadFailed', {
                        name: f.name,
                        message: r.message,
                    }),
                );
            }
            setProgress({ done: i + 1, total: files.length });
        }
        if (files.length > 1 && ok > 0)
            toast.success(t('library.uploaded', { count: ok }));
        setProgress(null);
        if (input.current) input.current.value = '';
        onDone();
    };
    return (
        <div className="space-y-3">
            <div
                role="button"
                tabIndex={0}
                autoFocus={autoFocus}
                data-testid="library-drop"
                onClick={() => !progress && input.current?.click()}
                onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !progress) {
                        e.preventDefault();
                        input.current?.click();
                    }
                }}
                onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setOver(false);
                    if (!progress) void upload([...e.dataTransfer.files]);
                }}
                className={cn(
                    'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-input bg-muted/30 px-4 py-8 text-center transition-all outline-none hover:border-primary/50 hover:bg-accent/30 focus-visible:ring-3 focus-visible:ring-ring/50',
                    over && 'scale-[1.01] border-primary bg-accent/50',
                )}
            >
                <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    {progress ? <Spinner /> : <FileUp className="size-5" />}
                </span>
                <p className="text-sm font-medium">
                    {progress
                        ? t('library.uploading', progress)
                        : t('library.upload')}
                </p>
                <p className="text-xs text-muted-foreground">
                    {t('library.dropHint')}
                </p>
                <input
                    ref={input}
                    // eslint-disable-next-line no-restricted-syntax
                    type="file"
                    multiple
                    className="sr-only"
                    tabIndex={-1}
                    data-testid="library-file-input"
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => void upload([...(e.target.files ?? [])])}
                />
            </div>
            <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm">
                    <Switch
                        checked={share}
                        onCheckedChange={setShare}
                        data-testid="library-upload-share"
                    />
                    {t('library.shareNew')}
                </label>
                <Input
                    value={folder}
                    onChange={(e) => setFolder(e.target.value)}
                    placeholder={t('library.folderForUpload')}
                    aria-label={t('library.folderForUpload')}
                    list="library-folders"
                    className="h-8 w-64"
                />
                <datalist id="library-folders">
                    {folders.map((f) => (
                        <option key={f} value={f} />
                    ))}
                </datalist>
            </div>
        </div>
    );
}

function Toolbar({
    filter,
    setFilter,
    view,
    setView,
    folders,
    tags,
    owners,
    me,
}: {
    filter: LibraryFilter;
    setFilter: (f: LibraryFilter) => void;
    view: 'grid' | 'list';
    setView: (v: 'grid' | 'list') => void;
    folders: string[];
    tags: string[];
    owners: [string, string][];
    me: string;
}) {
    const t = useT();
    const sel = (
        value: string | undefined,
        set: (v: string) => void,
        label: string,
        all: string,
        items: [string, string][],
        testId: string,
    ) => (
        <Select
            value={value || ALL}
            onValueChange={(v) => set(v === ALL ? '' : v)}
        >
            <SelectTrigger
                className="h-9 w-40"
                aria-label={label}
                data-testid={testId}
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={ALL}>{all}</SelectItem>
                {items.map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                        {l}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
    const active = Object.values(filter).some(Boolean);
    return (
        <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                    value={filter.q ?? ''}
                    onChange={(e) =>
                        setFilter({ ...filter, q: e.target.value })
                    }
                    placeholder={t('library.filters.search')}
                    aria-label={t('library.filters.search')}
                    className="pl-8"
                    data-testid="library-search"
                />
            </div>
            {sel(
                filter.kind,
                (v) => setFilter({ ...filter, kind: v as AssetKind | '' }),
                t('library.filters.kind'),
                t('library.filters.allKinds'),
                KINDS.map((k) => [k, t(`library.kinds.${k}`)]),
                'library-filter-kind',
            )}
            {tags.length > 0 &&
                sel(
                    filter.tag,
                    (v) => setFilter({ ...filter, tag: v }),
                    t('library.filters.tag'),
                    t('library.filters.allTags'),
                    tags.map((x) => [x, `#${x}`]),
                    'library-filter-tag',
                )}
            {folders.length > 0 &&
                sel(
                    filter.folder,
                    (v) => setFilter({ ...filter, folder: v }),
                    t('library.filters.folder'),
                    t('library.filters.allFolders'),
                    folders.map((x) => [x, x]),
                    'library-filter-folder',
                )}
            {sel(
                filter.owner,
                (v) => setFilter({ ...filter, owner: v }),
                t('library.filters.owner'),
                t('library.filters.allOwners'),
                owners.map(([id, n]) => [
                    id,
                    id === me ? t('library.filters.mine') : n,
                ]),
                'library-filter-owner',
            )}
            {sel(
                filter.visibility,
                (v) =>
                    setFilter({
                        ...filter,
                        visibility: v as 'private' | 'team' | '',
                    }),
                t('library.filters.visibility'),
                t('library.filters.allVisibility'),
                [
                    ['private', t('library.visibility.private')],
                    ['team', t('library.visibility.team')],
                ],
                'library-filter-visibility',
            )}
            {active && (
                <Button variant="ghost" size="sm" onClick={() => setFilter({})}>
                    {t('library.filters.clear')}
                </Button>
            )}
            <Segmented
                value={view}
                onValueChange={setView}
                options={[
                    {
                        value: 'grid',
                        label: t('library.view.grid'),
                        icon: <LayoutGrid />,
                    },
                    {
                        value: 'list',
                        label: t('library.view.list'),
                        icon: <List />,
                    },
                ]}
            />
        </div>
    );
}

function AssetTable({
    rows,
    menu,
    onOpen,
}: {
    rows: MediaAsset[];
    menu: (a: MediaAsset) => React.ReactNode;
    onOpen: (a: MediaAsset) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const formatDateTime = useFormatDateTime();
    return (
        <ClientDataTable
            rows={rows}
            rowId={(a) => a.id}
            storageKey="library"
            initialSort="-created"
            rowTestId="library-row"
            onRowClick={onOpen}
            rowActions={menu}
            columns={[
                {
                    id: 'name',
                    header: t('library.columns.name'),
                    hideable: false,
                    sortValue: (a) => a.name.toLowerCase(),
                    cell: (a) => (
                        <div className="flex min-w-0 items-center gap-2">
                            <AssetThumb
                                asset={a}
                                className="size-9 shrink-0 rounded-md [&_svg]:size-4"
                            />
                            <span className="truncate font-medium">
                                {a.name}
                            </span>
                        </div>
                    ),
                },
                {
                    id: 'kind',
                    header: t('library.columns.kind'),
                    sortValue: (a) => a.kind,
                    cell: (a) => {
                        const Icon = KIND_ICON[a.kind];
                        return (
                            <span className="flex items-center gap-1.5 text-sm">
                                <Icon className="size-4 text-muted-foreground" />
                                {t(`library.kinds.${a.kind}`)}
                            </span>
                        );
                    },
                },
                {
                    id: 'size',
                    header: t('library.columns.size'),
                    sortValue: (a) => a.size_bytes,
                    cell: (a) => (
                        <span className="text-sm whitespace-nowrap">
                            {formatBytes(a.size_bytes, locale)}
                        </span>
                    ),
                },
                {
                    id: 'folder',
                    header: t('library.columns.folder'),
                    sortValue: (a) => a.folder,
                    cell: (a) => (
                        <span className="text-sm text-muted-foreground">
                            {a.folder || '—'}
                        </span>
                    ),
                },
                {
                    id: 'tags',
                    header: t('library.columns.tags'),
                    cell: (a) => (
                        <div className="flex flex-wrap gap-1">
                            {a.tags.map((x) => (
                                <Badge key={x} variant="secondary">
                                    {x}
                                </Badge>
                            ))}
                        </div>
                    ),
                },
                {
                    id: 'owner',
                    header: t('library.columns.owner'),
                    sortValue: (a) => a.owner_name ?? '',
                    cell: (a) => (
                        <span className="text-sm">{a.owner_name ?? '—'}</span>
                    ),
                },
                {
                    id: 'visibility',
                    header: t('library.columns.visibility'),
                    sortValue: (a) => a.visibility,
                    cell: (a) => (
                        <Badge
                            variant={
                                a.visibility === 'team' ? 'default' : 'outline'
                            }
                        >
                            <VisibilityIcon v={a.visibility} />
                            {t(`library.visibility.${a.visibility}`)}
                        </Badge>
                    ),
                },
                {
                    id: 'used',
                    header: t('library.columns.used'),
                    sortValue: (a) => a.use_count,
                    cell: (a) => (
                        <span className="text-sm tabular-nums">
                            {a.use_count}
                        </span>
                    ),
                },
                {
                    id: 'created',
                    header: t('library.columns.created'),
                    sortValue: (a) => a.created_at,
                    cell: (a) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(a.created_at)}
                        </span>
                    ),
                },
            ]}
        />
    );
}

function DetailSheet({
    id,
    onClose,
    mayEdit,
    me,
    folders,
    onSaved,
    onCopyLink,
    onDelete,
}: {
    id: string | null;
    onClose: () => void;
    mayEdit: (a: MediaAsset) => boolean;
    me: string;
    folders: string[];
    onSaved: (a: MediaAsset) => void;
    onCopyLink: (a: MediaAsset) => void;
    onDelete: (a: MediaAsset) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const formatDateTime = useFormatDateTime();
    const [detail, setDetail] = useState<MediaAssetDetail | null>(null);
    const [form, setForm] = useState({ name: '', folder: '', tags: '' });
    const [saving, startSave] = useTransition();
    const [loadedFor, setLoadedFor] = useState<string | null>(null);

    if (id && id !== loadedFor) {
        setLoadedFor(id);
        setDetail(null);
        void getAssetAction(id).then((r) => {
            if (notify(r)) {
                setDetail(r.data);
                setForm({
                    name: r.data.name,
                    folder: r.data.folder,
                    tags: r.data.tags.join(', '),
                });
            }
        });
    }
    if (!id && loadedFor) setLoadedFor(null);

    const a = detail;
    const editable = a ? mayEdit(a) : false;
    const save = () =>
        startSave(async () => {
            if (!a) return;
            const r = await updateAssetAction(a.id, {
                name: form.name,
                folder: form.folder,
                tags: parseTags(form.tags),
            });
            if (notify(r)) {
                onSaved(r.data);
                setDetail({ ...a, ...r.data });
            }
        });
    const setVisibility = async (team: boolean) => {
        if (!a) return;
        const r = await updateAssetAction(a.id, {
            visibility: team ? 'team' : 'private',
        });
        if (notify(r)) {
            onSaved(r.data);
            setDetail({ ...a, ...r.data });
        }
    };
    const dims =
        a?.width && a.height ? `${a.width} × ${a.height} px` : undefined;
    const duration =
        a?.duration_ms != null
            ? `${Math.round(a.duration_ms / 100) / 10} s`
            : undefined;
    return (
        <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
            <SheetContent
                className="w-full overflow-y-auto sm:max-w-lg"
                data-testid="library-detail"
            >
                <SheetHeader>
                    <SheetTitle className="truncate pr-8">
                        {a?.name ?? t('library.detail.title')}
                    </SheetTitle>
                    <SheetDescription>
                        {t('library.detail.title')}
                    </SheetDescription>
                </SheetHeader>
                {!a ? (
                    <div className="flex justify-center p-8">
                        <Spinner />
                    </div>
                ) : (
                    <div className="space-y-5 px-4 pb-6">
                        <Preview asset={a} />
                        <div className="flex flex-wrap gap-2">
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onCopyLink(a)}
                                data-testid="library-copy-link"
                            >
                                <Copy /> {t('library.actions.copyLink')}
                            </Button>
                            <Button size="sm" variant="outline" asChild>
                                <a href={`/bff/library/${a.id}?download=1`}>
                                    <Download /> {t('library.actions.download')}
                                </a>
                            </Button>
                            {editable && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-destructive"
                                    onClick={() => onDelete(a)}
                                >
                                    <Trash2 /> {t('library.actions.delete')}
                                </Button>
                            )}
                        </div>

                        <section className="space-y-3">
                            <h3 className="text-sm font-medium">
                                {t('library.detail.metadata')}
                            </h3>
                            {!editable && (
                                <p className="text-xs text-muted-foreground">
                                    {t('library.detail.readOnly')}
                                </p>
                            )}
                            <div className="space-y-1.5">
                                <Label htmlFor="asset-name">
                                    {t('library.detail.name')}
                                </Label>
                                <Input
                                    id="asset-name"
                                    value={form.name}
                                    disabled={!editable}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name: e.target.value,
                                        })
                                    }
                                />
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="asset-folder">
                                        <FolderInput className="size-3.5" />{' '}
                                        {t('library.detail.folder')}
                                    </Label>
                                    <Input
                                        id="asset-folder"
                                        value={form.folder}
                                        disabled={!editable}
                                        list="library-folders-detail"
                                        placeholder={t('library.noFolder')}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                folder: e.target.value,
                                            })
                                        }
                                    />
                                    <datalist id="library-folders-detail">
                                        {folders.map((f) => (
                                            <option key={f} value={f} />
                                        ))}
                                    </datalist>
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="asset-tags">
                                        {t('library.detail.tags')}
                                    </Label>
                                    <Input
                                        id="asset-tags"
                                        value={form.tags}
                                        disabled={!editable}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                tags: e.target.value,
                                            })
                                        }
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        {t('library.detail.tagsHint')}
                                    </p>
                                </div>
                            </div>
                            {editable && (
                                <Button
                                    size="sm"
                                    onClick={save}
                                    disabled={saving || !form.name.trim()}
                                >
                                    {saving && <Spinner />}{' '}
                                    {t('library.detail.save')}
                                </Button>
                            )}
                            <label className="flex items-start justify-between gap-3 rounded-lg border p-3">
                                <span>
                                    <span className="block text-sm font-medium">
                                        {t('library.picker.shareWithTeam')}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {t(
                                            a.visibility === 'team'
                                                ? 'library.visibility.teamHint'
                                                : 'library.visibility.privateHint',
                                        )}
                                    </span>
                                </span>
                                <Switch
                                    checked={a.visibility === 'team'}
                                    data-testid="library-detail-share"
                                    disabled={
                                        !editable ||
                                        (a.visibility === 'team' &&
                                            a.owner_id !== me)
                                    }
                                    onCheckedChange={(v) =>
                                        void setVisibility(v)
                                    }
                                />
                            </label>
                            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                                <dt className="text-muted-foreground">
                                    {t('library.detail.type')}
                                </dt>
                                <dd>
                                    {t(`library.kinds.${a.kind}`)} ·{' '}
                                    <code className="text-xs">
                                        {a.mime_type}
                                    </code>
                                </dd>
                                <dt className="text-muted-foreground">
                                    {t('library.detail.size')}
                                </dt>
                                <dd>{formatBytes(a.size_bytes, locale)}</dd>
                                {dims && (
                                    <>
                                        <dt className="text-muted-foreground">
                                            {t('library.detail.dimensions')}
                                        </dt>
                                        <dd>{dims}</dd>
                                    </>
                                )}
                                {duration && (
                                    <>
                                        <dt className="text-muted-foreground">
                                            {t('library.detail.duration')}
                                        </dt>
                                        <dd>{duration}</dd>
                                    </>
                                )}
                                <dt className="text-muted-foreground">
                                    {t('library.detail.owner')}
                                </dt>
                                <dd>{a.owner_name ?? '—'}</dd>
                                <dt className="text-muted-foreground">
                                    {t('library.detail.created')}
                                </dt>
                                <dd>{formatDateTime(a.created_at)}</dd>
                                <dt className="text-muted-foreground">
                                    {t('library.detail.lastUsed')}
                                </dt>
                                <dd>
                                    {a.last_used_at
                                        ? `${formatDateTime(a.last_used_at)} · ${t('library.detail.useCount', { count: a.use_count })}`
                                        : t('library.detail.neverUsed')}
                                </dd>
                                <dt className="text-muted-foreground">
                                    {t('library.detail.checksum')}
                                </dt>
                                <dd
                                    className="truncate font-mono text-xs"
                                    title={a.checksum}
                                >
                                    {a.checksum}
                                </dd>
                            </dl>
                        </section>

                        <section
                            className="space-y-2"
                            data-testid="library-uses"
                        >
                            <h3 className="text-sm font-medium">
                                {t('library.detail.uses')}
                            </h3>
                            {a.uses.length === 0 ? (
                                <p className="text-sm text-muted-foreground">
                                    {t('library.detail.noUses')}
                                </p>
                            ) : (
                                <ul className="space-y-1.5">
                                    {a.uses.map((u) => (
                                        <li
                                            key={`${u.kind}-${u.id}`}
                                            className="flex items-center gap-2 text-sm"
                                        >
                                            <Badge variant="outline">
                                                {t(
                                                    `library.useKinds.${u.kind}`,
                                                )}
                                            </Badge>
                                            <UseLink
                                                kind={u.kind}
                                                id={u.id}
                                                label={u.label}
                                            />
                                            {u.active && (
                                                <Badge variant="secondary">
                                                    {t('library.detail.active')}
                                                </Badge>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>
                )}
            </SheetContent>
        </Sheet>
    );
}

function UseLink({
    kind,
    id,
    label,
}: {
    kind: string;
    id: string;
    label: string;
}) {
    const href =
        kind === 'campaign'
            ? `/campaigns/${id}`
            : kind === 'automation'
              ? `/automations/${id}`
              : kind === 'offer'
                ? '/templates/offers'
                : undefined;
    return href ? (
        <a href={href} className="truncate underline-offset-4 hover:underline">
            {label || id}
        </a>
    ) : (
        <span className="truncate">{label || id}</span>
    );
}

function Preview({ asset: a }: { asset: MediaAsset }) {
    const t = useT();
    const src = `/bff/library/${a.id}`;
    return (
        <div
            className="overflow-hidden rounded-lg border bg-muted/40"
            data-testid="library-preview"
        >
            {a.kind === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element -- a streamed private file
                <img
                    src={src}
                    alt={a.name}
                    className="max-h-80 w-full object-contain"
                />
            ) : a.kind === 'video' ? (
                <video
                    src={src}
                    controls
                    preload="metadata"
                    className="max-h-80 w-full"
                />
            ) : a.kind === 'audio' ? (
                <audio
                    src={src}
                    controls
                    preload="metadata"
                    className="w-full p-3"
                />
            ) : (
                <div className="flex flex-col items-center gap-2 p-8 text-sm text-muted-foreground">
                    <AssetThumb
                        asset={a}
                        className="size-16 rounded-lg bg-transparent"
                    />
                    {t('library.detail.noPreview')}
                </div>
            )}
        </div>
    );
}

function DeleteDialog({
    asset,
    onClose,
    onDeleted,
}: {
    asset: MediaAsset | null;
    onClose: () => void;
    onDeleted: (id: string) => void;
}) {
    const t = useT();
    const [uses, setUses] = useState<
        { kind: string; id: string; label: string }[] | null
    >(null);
    const [pending, startDelete] = useTransition();
    const [shownFor, setShownFor] = useState<string | null>(null);
    if ((asset?.id ?? null) !== shownFor) {
        setShownFor(asset?.id ?? null);
        setUses(null);
    }
    const run = (force: boolean) =>
        startDelete(async () => {
            if (!asset) return;
            const r = await deleteAssetAction(asset.id, force);
            if (!r.ok && r.code === 'ASSET_IN_USE' && 'uses' in r) {
                setUses(r.uses);
                return;
            }
            if (notify(r as Parameters<typeof notify>[0])) {
                onDeleted(asset.id);
                onClose();
            }
        });
    return (
        <AlertDialog open={!!asset} onOpenChange={(o) => !o && onClose()}>
            <AlertDialogContent data-testid="library-delete">
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {uses
                            ? t('library.delete.inUseTitle', {
                                  name: asset?.name ?? '',
                              })
                            : t('library.delete.title', {
                                  name: asset?.name ?? '',
                              })}
                    </AlertDialogTitle>
                    <AlertDialogDescription asChild>
                        <div>
                            {uses ? (
                                <>
                                    <p>{t('library.delete.inUse')}</p>
                                    <ul
                                        className="mt-2 list-disc pl-5"
                                        data-testid="library-delete-uses"
                                    >
                                        {uses.map((u) => (
                                            <li key={`${u.kind}-${u.id}`}>
                                                {t(
                                                    `library.useKinds.${u.kind as 'campaign'}`,
                                                )}
                                                : {u.label}
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            ) : (
                                <p>{t('library.delete.description')}</p>
                            )}
                        </div>
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                    <AlertDialogAction
                        variant="destructive"
                        disabled={pending}
                        data-testid="library-delete-confirm"
                        onClick={(e) => {
                            e.preventDefault();
                            run(!!uses);
                        }}
                    >
                        {pending && <Spinner />}
                        {uses
                            ? t('library.delete.force')
                            : t('library.actions.delete')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
