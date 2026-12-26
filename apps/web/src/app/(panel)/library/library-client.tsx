'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    ChevronRight,
    Clock,
    Copy,
    Download,
    FileUp,
    FolderInput,
    FolderOpen,
    FolderPlus,
    HardDrive,
    LayoutGrid,
    List,
    Lock,
    MoreHorizontal,
    Pencil,
    TextCursorInput,
    Search,
    Settings2,
    Trash2,
    Upload,
    UserRound,
    Users,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import {
    AssetThumb,
    KIND_ICON,
    resetLibrarySummary,
    uploadToLibrary,
} from '@/components/media-library/shared';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { HelpLink } from '@/components/help-link';
import { useLocale, useT } from '@/i18n/client';
import { intlLocale } from '@/i18n/config';
import {
    folderName,
    folderTrail,
    folderTree,
    joinFolder,
    LIBRARY_VIEWS,
    libraryPlace,
    parentFolder,
    placeQuery,
    type AssetKind,
    type FolderLike,
    type LibraryPlace,
    type LibraryView,
} from '@/lib/media-library';
import { formatBytes, usagePercent } from '@/lib/plan';
import type { MediaAsset, MediaFolder, MediaLibrarySummary } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    assetLinkAction,
    deleteAssetsAction,
    listLibraryAction,
    removeFolderAction,
    renameFolderAction,
    saveLibrarySettingsAction,
    updateAssetAction,
    updateAssetsAction,
} from './actions';
import { DeleteDialog, DetailSheet } from './detail';
import {
    ASSET_DRAG,
    FolderNameDialog,
    FolderTile,
    FolderTree,
    MoveDialog,
    useFolderDrop,
    type FolderEdit,
} from './folders';
import { ImportTemplateMediaButton } from './template-media';

const ALL = '__all';
const PAGE = 200;
const KINDS: AssetKind[] = ['image', 'video', 'document', 'audio'];
const VIEW_ICON = {
    files: HardDrive,
    recent: Clock,
    mine: UserRound,
    team: Users,
} satisfies Record<LibraryView, unknown>;

type Filter = { q: string; kind: string; tag: string; owner: string };
const NO_FILTER: Filter = { q: '', kind: '', tag: '', owner: '' };

/** What is listed: a place, or (with a filter) the files of every folder. */
function requestOf(place: LibraryPlace, f: Filter, me: string) {
    const { owner_id, folder, visibility } = placeQuery(place, me);
    const filtered = Object.values(f).some((v) => v.trim());
    return {
        q: f.q.trim() || undefined,
        kind: f.kind || undefined,
        tag: f.tag || undefined,
        owner: f.owner || owner_id,
        visibility,
        folder: filtered ? undefined : folder,
    };
}

export function LibraryClient({
    summary,
    folders: rawFolders,
    place: firstPlace,
    assets: initial,
    next: initialNext,
    me,
    canUpload,
    canManage,
    canImport,
    openAsset,
    focusUpload,
}: {
    summary: MediaLibrarySummary;
    folders: MediaFolder[];
    /** Where `assets` were read. */
    place: LibraryPlace;
    assets: MediaAsset[];
    next?: string;
    me: string;
    canUpload: boolean;
    canManage: boolean;
    /** May sync the templates and save their images. */
    canImport: boolean;
    /** A file to open at once (?asset=). */
    openAsset?: string;
    /** Focus the upload area (?upload=1). */
    focusUpload?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const ask = useConfirm();
    const params = useSearchParams();
    const place = libraryPlace(params.get('view'), params.get('folder'));
    const { view, folder } = place;

    const [layout, setLayout] = useState<'grid' | 'list'>('grid');
    const [filter, setFilter] = useState<Filter>(NO_FILTER);
    // What is typed is searched a moment later.
    const [q, setQ] = useState('');
    useEffect(() => {
        if (q === filter.q) return;
        const timer = setTimeout(() => setFilter((f) => ({ ...f, q })), 300);
        return () => clearTimeout(timer);
    }, [q, filter.q]);
    const filtered = Object.values(filter).some((v) => v.trim());

    const request = requestOf(place, filter, me);
    const key = JSON.stringify(request);
    const [list, setList] = useState({
        key: JSON.stringify(requestOf(firstPlace, NO_FILTER, me)),
        assets: initial,
        next: initialNext,
    });
    const [version, setVersion] = useState(0);
    const loaded = useRef({ key: list.key, version: 0 });
    useEffect(() => {
        if (loaded.current.key === key && loaded.current.version === version)
            return;
        let stale = false;
        void listLibraryAction({ ...JSON.parse(key), limit: PAGE }).then(
            (r) => {
                if (stale) return;
                loaded.current = { key, version };
                setList({
                    key,
                    assets: notify(r) ? r.data.assets : [],
                    next: r.ok ? r.data.next : undefined,
                });
            },
        );
        return () => {
            stale = true;
        };
    }, [key, version]);
    const loading = list.key !== key;
    const assets = list.assets;
    const setAssets = (f: (a: MediaAsset[]) => MediaAsset[]) =>
        setList((l) => ({ ...l, assets: f(l.assets) }));
    /** Reads the files, the folders and the usage again. */
    const refresh = () => {
        setVersion((v) => v + 1);
        router.refresh();
    };

    const folders = useMemo(
        () => folderTree(rawFolders, intlLocale(locale), canManage),
        [rawFolders, locale, canManage],
    );
    const here =
        view === 'files' && !filtered
            ? folders.filter((f) => parentFolder(f.path) === folder)
            : [];
    // The uploaders seen so far: a filter must not empty its own list.
    const [owners, setOwners] = useState<Record<string, string>>({});
    const unseen = assets.filter((a) => a.owner_id && !(a.owner_id in owners));
    if (unseen.length) {
        setOwners({
            ...owners,
            ...Object.fromEntries(
                unseen.map((a) => [a.owner_id, a.owner_name ?? '—']),
            ),
        });
    }

    const [open, setOpen] = useState<string | null>(openAsset ?? null);
    // The open file's name is about to be changed.
    const [renaming, setRenaming] = useState(false);
    const [deleting, setDeleting] = useState<MediaAsset | null>(null);
    const [edit, setEdit] = useState<FolderEdit | null>(null);
    const [moving, setMoving] = useState<
        | { ids: string[]; from: string; clear?: () => void }
        | { folder: FolderLike }
        | null
    >(null);
    const [picked, setPicked] = useState<string[]>([]);
    const [busy, startBusy] = useTransition();
    const [loadingMore, startMore] = useTransition();

    const go = (p: { view?: LibraryView; folder?: string }) => {
        const n = new URLSearchParams();
        if (p.view && p.view !== 'files') n.set('view', p.view);
        if (p.folder) n.set('folder', p.folder);
        const s = n.toString();
        window.history.pushState(null, '', `/library${s ? `?${s}` : ''}`);
        setFilter(NO_FILTER);
        setQ('');
        setPicked([]);
    };
    const mayEdit = (a: MediaAsset) =>
        a.owner_id === me || (a.visibility === 'team' && canManage);
    const newFolder = (parent: string) =>
        new Promise<string | null>((done) =>
            setEdit({ mode: 'new', parent, done }),
        );

    const change = async (
        a: MediaAsset,
        body: Parameters<typeof updateAssetAction>[1],
    ) => {
        const r = await updateAssetAction(a.id, body);
        if (notify(r)) refresh();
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
            const r = await listLibraryAction({
                ...request,
                cursor: list.next,
                limit: PAGE,
            });
            if (notify(r)) {
                setList((l) =>
                    l.key === key
                        ? {
                              key,
                              assets: [...l.assets, ...r.data.assets],
                              next: r.data.next,
                          }
                        : l,
                );
            }
        });
    const changeMany = (
        ids: string[],
        what: Parameters<typeof updateAssetsAction>[1],
        done: 'moved' | 'shared',
        clear?: () => void,
    ) =>
        startBusy(async () => {
            const r = await updateAssetsAction(ids, what);
            if (!notify(r)) return;
            toast.success(t(`library.bulk.${done}`, { count: r.data.done }));
            if (r.data.failed)
                toast.error(t('library.bulk.failed', { count: r.data.failed }));
            setMoving(null);
            clear?.();
            refresh();
        });
    const dropOn = canUpload
        ? (ids: string[], to: string) =>
              changeMany(ids, { folder: to }, 'moved', () => setPicked([]))
        : undefined;
    const deleteMany = async (ids: string[], clear: () => void) => {
        const ok = await ask({
            title: t('library.bulk.deleteTitle', { count: ids.length }),
            description: t('library.bulk.deleteText'),
            confirmLabel: t('library.actions.delete'),
            destructive: true,
        });
        if (!ok) return;
        startBusy(async () => {
            const r = await deleteAssetsAction(ids);
            if (!notify(r)) return;
            const { deleted, inUse, failed } = r.data;
            if (deleted.length)
                toast.success(
                    t('library.bulk.deleted', { count: deleted.length }),
                );
            if (inUse) toast.error(t('library.bulk.inUse', { count: inUse }));
            if (failed)
                toast.error(t('library.bulk.failed', { count: failed }));
            clear();
            refresh();
        });
    };
    const removeFolder = async (f: FolderLike) => {
        const ok = await ask({
            title: t('library.folders.removeTitle', {
                name: folderName(f.path),
            }),
            description: t('library.folders.removeText'),
            confirmLabel: t('library.folders.remove'),
            destructive: true,
        });
        if (ok && notify(await removeFolderAction(f.path))) refresh();
    };
    const moveFolder = (f: FolderLike, to: string) =>
        startBusy(async () => {
            const path = joinFolder(to, folderName(f.path));
            if (notify(await renameFolderAction(f.path, path))) {
                setMoving(null);
                refresh();
            }
        });

    const input = useRef<HTMLInputElement>(null);
    const [share, setShare] = useState(summary.settings.share_by_default);
    const [shareNew, setShareNew] = useState(share);
    const uploading = view === 'files' && !filtered;
    /** A file that was uploaded before stays where it is: says where. */
    const alreadyThere = (a: MediaAsset) => {
        const elsewhere = uploading && a.folder !== folder;
        toast.info(
            t('library.existsIn', {
                name: a.name,
                folder: folderName(a.folder) || t('library.noFolder'),
            }),
            uploading && !elsewhere
                ? undefined
                : {
                      duration: 12_000,
                      action:
                          elsewhere && mayEdit(a)
                              ? {
                                    label: t('library.moveHere'),
                                    onClick: () =>
                                        changeMany([a.id], { folder }, 'moved'),
                                }
                              : {
                                    label: t('library.openFolder'),
                                    onClick: () => go({ folder: a.folder }),
                                },
                  },
        );
    };
    const uploads = useUploads({
        folder: uploading ? folder : '',
        share: shareNew,
        onExisting: alreadyThere,
        onDone: (changed) => {
            if (input.current) input.current.value = '';
            // Reading the page again without a connection would leave it.
            if (changed) refresh();
        },
    });
    const [over, setOver] = useState(false);
    const filesOver = (e: React.DragEvent) =>
        canUpload && e.dataTransfer.types.includes('Files');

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
                // Renaming: the cursor belongs in the name, which the open menu
                // kept it from.
                onCloseAutoFocus={(e) => {
                    if (!renaming) return;
                    e.preventDefault();
                    document.getElementById('asset-name')?.focus();
                }}
            >
                <DropdownMenuItem onSelect={() => setOpen(a.id)}>
                    <Pencil /> {t('library.actions.open')}
                </DropdownMenuItem>
                {mayEdit(a) && (
                    <DropdownMenuItem
                        onSelect={() => {
                            setRenaming(true);
                            setOpen(a.id);
                        }}
                    >
                        <TextCursorInput /> {t('library.actions.rename')}
                    </DropdownMenuItem>
                )}
                {mayEdit(a) && (
                    <DropdownMenuItem
                        onSelect={() =>
                            setMoving({ ids: [a.id], from: a.folder })
                        }
                    >
                        <FolderInput /> {t('library.actions.move')}
                    </DropdownMenuItem>
                )}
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
    const bulk = (ids: string[], clear: () => void) => {
        const rows = assets.filter((a) => ids.includes(a.id));
        const from = rows.every((a) => a.folder === rows[0]?.folder)
            ? (rows[0]?.folder ?? '')
            : folder;
        return (
            <>
                {busy && <Spinner />}
                <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setMoving({ ids, from, clear })}
                >
                    <FolderInput /> {t('library.folders.move')}
                </Button>
                <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                        changeMany(ids, { visibility: 'team' }, 'shared', clear)
                    }
                >
                    <Users /> {t('library.actions.share')}
                </Button>
                <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void deleteMany(ids, clear)}
                >
                    <Trash2 /> {t('library.actions.delete')}
                </Button>
            </>
        );
    };

    const upload = uploads.start;
    return (
        <div className="space-y-4">
            {/* Laid out by the room there is, not the window: a drawer or the
            assistant may stand beside the page. */}
            <div className="@container space-y-4">
                {/* The views, one tap away where the side column is hidden. */}
                <nav
                    aria-label={t('library.title')}
                    className="flex gap-1.5 overflow-x-auto pb-1 @[56rem]:hidden"
                >
                    {LIBRARY_VIEWS.map((v) => (
                        <ViewButton
                            key={v}
                            view={v}
                            chip
                            active={view === v}
                            onClick={() => go({ view: v })}
                        />
                    ))}
                </nav>
                <div
                    className={cn(
                        'flex min-h-[32rem] overflow-hidden rounded-xl border bg-card transition-shadow',
                        over && 'ring-3 ring-primary/50',
                    )}
                    onDragOver={(e) => {
                        if (!filesOver(e)) return;
                        e.preventDefault();
                        setOver(true);
                    }}
                    onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node))
                            setOver(false);
                    }}
                    onDrop={(e) => {
                        setOver(false);
                        if (!filesOver(e)) return;
                        e.preventDefault();
                        void upload([...e.dataTransfer.files]);
                    }}
                >
                    <aside className="hidden w-60 shrink-0 flex-col border-r bg-muted/20 @[56rem]:flex">
                        <nav
                            aria-label={t('library.title')}
                            className="flex-1 space-y-0.5 overflow-y-auto p-3"
                        >
                            {LIBRARY_VIEWS.map((v) => (
                                <ViewButton
                                    key={v}
                                    view={v}
                                    active={view === v && !folder}
                                    onClick={() => go({ view: v })}
                                />
                            ))}
                            <div className="flex items-center justify-between pt-4 pb-1 pl-2">
                                <p className="text-xs font-medium text-muted-foreground">
                                    {t('library.folders.title')}
                                </p>
                                {canUpload && (
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        aria-label={t('library.folders.new')}
                                        title={t('library.folders.new')}
                                        onClick={() => void newFolder(folder)}
                                    >
                                        <FolderPlus />
                                    </Button>
                                )}
                            </div>
                            {folders.length ? (
                                <FolderTree
                                    folders={folders}
                                    current={view === 'files' ? folder : null}
                                    onOpen={(p) => go({ folder: p })}
                                    onDropAssets={dropOn}
                                />
                            ) : (
                                <p className="px-2 text-xs text-muted-foreground">
                                    {t('library.folders.none')}
                                </p>
                            )}
                        </nav>
                        <div className="border-t p-4">
                            <Usage summary={summary} />
                        </div>
                    </aside>

                    <div className="flex min-w-0 flex-1 flex-col">
                        <div className="space-y-3 border-b p-3 sm:p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                {view === 'files' && !filtered ? (
                                    <Trail
                                        folder={folder}
                                        onOpen={(p) => go({ folder: p })}
                                        onDropAssets={dropOn}
                                    />
                                ) : (
                                    <p className="mr-auto text-sm font-medium">
                                        {filtered
                                            ? t('library.results')
                                            : t(`library.views.${view}`)}
                                    </p>
                                )}
                                {canManage && (
                                    <ShareDefault
                                        share={share}
                                        onChange={async (v) => {
                                            setShare(v);
                                            setShareNew(v);
                                            const r =
                                                await saveLibrarySettingsAction(
                                                    v,
                                                );
                                            if (!notify(r)) {
                                                setShare(!v);
                                                setShareNew(!v);
                                            }
                                            resetLibrarySummary();
                                        }}
                                    />
                                )}
                                {canUpload && (
                                    <>
                                        {canImport && (
                                            <ImportTemplateMediaButton
                                                onDone={refresh}
                                            />
                                        )}
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            data-testid="library-new-folder"
                                            onClick={() =>
                                                void newFolder(folder)
                                            }
                                        >
                                            <FolderPlus />{' '}
                                            {t('library.folders.new')}
                                        </Button>
                                        <Button
                                            size="sm"
                                            disabled={!!uploads.progress}
                                            onClick={() =>
                                                input.current?.click()
                                            }
                                        >
                                            {uploads.progress ? (
                                                <Spinner />
                                            ) : (
                                                <Upload />
                                            )}{' '}
                                            {t('library.upload')}
                                        </Button>
                                    </>
                                )}
                            </div>
                            <Toolbar
                                q={q}
                                setQ={setQ}
                                filter={filter}
                                setFilter={(f) => {
                                    setFilter(f);
                                    setPicked([]);
                                }}
                                clear={
                                    filtered
                                        ? () => {
                                              setFilter(NO_FILTER);
                                              setQ('');
                                          }
                                        : undefined
                                }
                                layout={layout}
                                setLayout={(v) => {
                                    setLayout(v);
                                    setPicked([]);
                                }}
                                tags={summary.tags}
                                owners={view === 'mine' ? {} : owners}
                                me={me}
                            />
                        </div>

                        <div
                            className={cn(
                                'flex-1 space-y-4 p-3 transition-opacity sm:p-4',
                                loading && 'pointer-events-none opacity-60',
                            )}
                            aria-busy={loading}
                        >
                            {canUpload && !filtered && view === 'files' && (
                                <UploadZone
                                    autoFocus={focusUpload}
                                    folder={folder}
                                    progress={uploads.progress}
                                    share={shareNew}
                                    setShare={setShareNew}
                                    browse={() => input.current?.click()}
                                />
                            )}
                            {here.length > 0 && (
                                <div
                                    className="grid gap-3 @[30rem]:grid-cols-2 @[64rem]:grid-cols-3 @[88rem]:grid-cols-4"
                                    data-testid="library-folders"
                                >
                                    {here.map((f) => (
                                        <FolderTile
                                            key={f.path}
                                            folder={f}
                                            onOpen={() =>
                                                go({ folder: f.path })
                                            }
                                            onRename={() =>
                                                setEdit({
                                                    mode: 'rename',
                                                    folder: f,
                                                })
                                            }
                                            onMove={() =>
                                                setMoving({ folder: f })
                                            }
                                            onRemove={() =>
                                                void removeFolder(f)
                                            }
                                            onDropAssets={
                                                dropOn &&
                                                ((ids) => dropOn(ids, f.path))
                                            }
                                        />
                                    ))}
                                </div>
                            )}
                            {assets.length === 0 ? (
                                loading ? (
                                    <div className="flex justify-center p-10">
                                        <Spinner />
                                    </div>
                                ) : filtered ? (
                                    <p className="p-10 text-center text-sm text-muted-foreground">
                                        {t('library.noMatch')}
                                    </p>
                                ) : here.length > 0 ? null : (
                                    <Empty>
                                        <EmptyHeader>
                                            <EmptyMedia variant="icon">
                                                {folder ? (
                                                    <FolderOpen />
                                                ) : (
                                                    <FileUp />
                                                )}
                                            </EmptyMedia>
                                            <EmptyTitle>
                                                {folder || view !== 'files'
                                                    ? t('library.folders.empty')
                                                    : t('library.empty.title')}
                                            </EmptyTitle>
                                            <EmptyDescription>
                                                {folder && canUpload
                                                    ? t(
                                                          'library.folders.emptyHint',
                                                      )
                                                    : t(
                                                          'library.empty.description',
                                                      )}
                                            </EmptyDescription>
                                        </EmptyHeader>
                                        {!folder && (
                                            <HelpLink article="media-library" />
                                        )}
                                    </Empty>
                                )
                            ) : layout === 'grid' ? (
                                <div
                                    className="grid grid-cols-2 gap-3 @[36rem]:grid-cols-3 @[68rem]:grid-cols-4 @[88rem]:grid-cols-5"
                                    data-testid="library-grid"
                                >
                                    {assets.map((a) => (
                                        <AssetCard
                                            key={a.id}
                                            asset={a}
                                            folderShown={
                                                filtered || view !== 'files'
                                            }
                                            picked={picked.includes(a.id)}
                                            picking={picked.length > 0}
                                            dragIds={
                                                !canUpload || !mayEdit(a)
                                                    ? undefined
                                                    : picked.includes(a.id)
                                                      ? picked
                                                      : [a.id]
                                            }
                                            onPick={
                                                mayEdit(a)
                                                    ? (on) =>
                                                          setPicked((p) =>
                                                              on
                                                                  ? [...p, a.id]
                                                                  : p.filter(
                                                                        (x) =>
                                                                            x !==
                                                                            a.id,
                                                                    ),
                                                          )
                                                    : undefined
                                            }
                                            onOpen={() => setOpen(a.id)}
                                            menu={menu(a)}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <AssetTable
                                    rows={assets}
                                    menu={menu}
                                    onOpen={(a) => setOpen(a.id)}
                                    bulk={canUpload ? bulk : undefined}
                                />
                            )}
                            {list.next && !loading && (
                                <div className="flex justify-center">
                                    <Button
                                        variant="outline"
                                        onClick={loadMore}
                                        disabled={loadingMore}
                                    >
                                        {loadingMore && <Spinner />}{' '}
                                        {t('library.loadMore')}
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
                <div className="rounded-xl border p-4 @[56rem]:hidden">
                    <Usage summary={summary} />
                </div>
            </div>

            {canUpload && (
                <input
                    ref={input}
                    // eslint-disable-next-line no-restricted-syntax
                    type="file"
                    multiple
                    className="sr-only"
                    tabIndex={-1}
                    aria-label={t('library.upload')}
                    data-testid="library-file-input"
                    onChange={(e) => void upload([...(e.target.files ?? [])])}
                />
            )}
            {picked.length > 0 && layout === 'grid' && (
                <div
                    data-bottom-bar
                    className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
                    data-testid="library-bulk"
                >
                    <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-2xl border bg-popover/95 p-2 pl-4 text-popover-foreground shadow-2xl shadow-black/15 backdrop-blur-xl">
                        <span className="mr-1 text-sm font-medium tabular-nums">
                            {t('table.selected', { count: picked.length })}
                        </span>
                        {bulk(picked, () => setPicked([]))}
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t('table.clearSelection')}
                            onClick={() => setPicked([])}
                        >
                            <X />
                        </Button>
                    </div>
                </div>
            )}

            <DetailSheet
                id={open}
                rename={renaming}
                onClose={() => {
                    setOpen(null);
                    setRenaming(false);
                }}
                mayEdit={mayEdit}
                me={me}
                folders={folders}
                onSaved={refresh}
                onNewFolder={() => newFolder('')}
                onCopyLink={copyLink}
                onDelete={(a) => setDeleting(a)}
            />
            <DeleteDialog
                asset={deleting}
                onClose={() => setDeleting(null)}
                onDeleted={(id) => {
                    setAssets((l) => l.filter((x) => x.id !== id));
                    setOpen(null);
                    refresh();
                }}
            />
            <MoveDialog
                open={!!moving}
                count={moving && 'ids' in moving ? moving.ids.length : 0}
                folder={
                    moving && 'folder' in moving
                        ? moving.folder.path
                        : undefined
                }
                from={
                    !moving
                        ? ''
                        : 'ids' in moving
                          ? moving.from
                          : parentFolder(moving.folder.path)
                }
                folders={folders}
                pending={busy}
                onNewFolder={() => newFolder('')}
                onMove={(to) => {
                    if (!moving) return;
                    if ('ids' in moving)
                        changeMany(
                            moving.ids,
                            { folder: to },
                            'moved',
                            moving.clear,
                        );
                    else moveFolder(moving.folder, to);
                }}
                onClose={() => setMoving(null)}
            />
            <FolderNameDialog
                edit={edit}
                folders={folders}
                onClose={() => setEdit(null)}
                onSaved={refresh}
            />
        </div>
    );
}

function ViewButton({
    view,
    active,
    chip,
    onClick,
}: {
    view: LibraryView;
    active: boolean;
    chip?: boolean;
    onClick: () => void;
}) {
    const t = useT();
    const Icon = VIEW_ICON[view];
    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={active ? 'true' : undefined}
            className={cn(
                'flex items-center gap-2 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                chip
                    ? 'rounded-full border px-3 py-1.5'
                    : 'w-full rounded-md px-2 py-1.5',
                active
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
        >
            <Icon className="size-4" />
            {t(`library.views.${view}`)}
        </button>
    );
}

/** The way to the open folder; files can be dropped on every step. */
function Trail({
    folder,
    onOpen,
    onDropAssets,
}: {
    folder: string;
    onOpen: (path: string) => void;
    onDropAssets?: (ids: string[], to: string) => void;
}) {
    const t = useT();
    const steps = ['', ...folderTrail(folder)];
    return (
        <nav
            aria-label={t('library.folders.title')}
            className="mr-auto flex min-w-0 flex-wrap items-center gap-0.5 text-sm"
            data-testid="library-trail"
        >
            {steps.map((p, i) => (
                <span key={p} className="flex min-w-0 items-center gap-0.5">
                    {i > 0 && (
                        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <TrailStep
                        label={p ? folderName(p) : t('library.views.files')}
                        last={i === steps.length - 1}
                        onOpen={() => onOpen(p)}
                        onDropAssets={
                            onDropAssets && ((ids) => onDropAssets(ids, p))
                        }
                    />
                </span>
            ))}
        </nav>
    );
}

function TrailStep({
    label,
    last,
    onOpen,
    onDropAssets,
}: {
    label: string;
    last: boolean;
    onOpen: () => void;
    onDropAssets?: (ids: string[]) => void;
}) {
    const drop = useFolderDrop(last ? undefined : onDropAssets);
    return (
        <button
            type="button"
            onClick={onOpen}
            aria-current={last ? 'location' : undefined}
            className={cn(
                'max-w-48 truncate rounded-md px-1.5 py-1 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                last ? 'font-medium' : 'text-muted-foreground',
                drop.over && 'bg-primary/15 ring-1 ring-primary',
            )}
            {...drop.props}
        >
            {label}
        </button>
    );
}

function AssetCard({
    asset: a,
    folderShown,
    picked,
    picking,
    dragIds,
    onPick,
    onOpen,
    menu,
}: {
    asset: MediaAsset;
    folderShown: boolean;
    picked: boolean;
    /** Something is selected: every card shows its box. */
    picking: boolean;
    /** What a drag from this card moves. */
    dragIds?: string[];
    onPick?: (on: boolean) => void;
    onOpen: () => void;
    menu: React.ReactNode;
}) {
    const t = useT();
    const locale = useLocale();
    return (
        <div
            role="button"
            tabIndex={0}
            data-testid="library-asset"
            data-name={a.name}
            draggable={!!dragIds}
            onDragStart={(e) => {
                if (!dragIds) return;
                e.dataTransfer.setData(ASSET_DRAG, dragIds.join(','));
                e.dataTransfer.effectAllowed = 'move';
            }}
            onClick={onOpen}
            // Not for Enter on the card's menu.
            onKeyDown={(e) =>
                e.key === 'Enter' && e.target === e.currentTarget && onOpen()
            }
            className={cn(
                'group relative overflow-hidden rounded-xl border bg-card text-left transition hover:border-primary/60 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                picked && 'border-primary ring-1 ring-primary',
            )}
        >
            {onPick && (
                <span
                    className={cn(
                        'absolute top-2 left-2 z-10 flex rounded-md bg-background/90 p-1 shadow-sm transition-opacity',
                        !picked &&
                            !picking &&
                            'opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100',
                    )}
                    onClick={(e) => e.stopPropagation()}
                >
                    <Checkbox
                        checked={picked}
                        aria-label={t('library.folders.pick', { name: a.name })}
                        onCheckedChange={(v) => onPick(v === true)}
                    />
                </span>
            )}
            <AssetThumb asset={a} className="aspect-[4/3] w-full" />
            <div className="flex items-start gap-1 p-2">
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" title={a.name}>
                        {a.name}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <VisibilityIcon v={a.visibility} />
                        <span className="truncate">
                            {t(`library.kinds.${a.kind}`)} ·{' '}
                            {formatBytes(a.size_bytes, locale)}
                        </span>
                    </p>
                    {folderShown && a.folder && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {a.folder.split('/').join(' / ')}
                        </p>
                    )}
                </div>
                {menu}
            </div>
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

/** Whether new uploads start shared with the team (library managers). */
function ShareDefault({
    share,
    onChange,
}: {
    share: boolean;
    onChange: (v: boolean) => void;
}) {
    const t = useT();
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('library.settings.title')}
                    title={t('library.settings.title')}
                    data-testid="library-settings"
                >
                    <Settings2 />
                </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-3">
                <p className="text-sm font-medium">
                    {t('library.settings.title')}
                </p>
                <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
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
                        onCheckedChange={onChange}
                    />
                </div>
            </PopoverContent>
        </Popover>
    );
}

/** Uploads files one after another into the open folder. */
function useUploads({
    folder,
    share,
    onExisting,
    onDone,
}: {
    folder: string;
    share: boolean;
    /** The library had the file already; it was not added again. */
    onExisting: (a: MediaAsset) => void;
    /** Finished; `changed`: there is something new to read, and a connection. */
    onDone: (changed: boolean) => void;
}) {
    const t = useT();
    const [progress, setProgress] = useState<{
        done: number;
        total: number;
    } | null>(null);
    const start = async (files: File[]) => {
        if (!files.length || progress) return;
        setProgress({ done: 0, total: files.length });
        let ok = 0;
        let reached = false;
        for (const [i, f] of files.entries()) {
            const r = await uploadToLibrary(
                f,
                { save: true, share },
                { folder },
            );
            if (r.ok) {
                reached = true;
                if (r.deduplicated) {
                    onExisting(r.asset);
                } else {
                    ok++;
                    if (files.length === 1)
                        toast.success(
                            t('library.uploadedOne', { name: r.asset.name }),
                        );
                }
            } else if (!r.message) {
                // No connection: the other files would fail the same way.
                toast.error(t('library.noConnection'));
                reached = false;
                break;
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
        onDone(reached);
    };
    return { progress, start };
}

/** Says where a dropped file goes and who will see it. */
function UploadZone({
    autoFocus,
    folder,
    progress,
    share,
    setShare,
    browse,
}: {
    autoFocus?: boolean;
    folder: string;
    progress: { done: number; total: number } | null;
    share: boolean;
    setShare: (v: boolean) => void;
    browse: () => void;
}) {
    const t = useT();
    return (
        <div className="flex flex-col gap-3 rounded-xl border-2 border-dashed border-input bg-muted/30 p-3 @[36rem]:flex-row @[36rem]:items-center">
            <button
                type="button"
                autoFocus={autoFocus}
                disabled={!!progress}
                data-testid="library-drop"
                onClick={browse}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    {progress ? <Spinner /> : <FileUp className="size-4" />}
                </span>
                <span className="min-w-0">
                    <span className="block text-sm font-medium">
                        {progress
                            ? t('library.uploading', progress)
                            : folder
                              ? t('library.folders.uploadTo', {
                                    folder: folderName(folder),
                                })
                              : t('library.upload')}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                        {t('library.dropHint')}
                    </span>
                </span>
            </button>
            <label className="flex items-center gap-2 text-sm">
                <Switch
                    checked={share}
                    onCheckedChange={setShare}
                    data-testid="library-upload-share"
                />
                {t('library.shareNew')}
            </label>
        </div>
    );
}

function Toolbar({
    q,
    setQ,
    filter,
    setFilter,
    clear,
    layout,
    setLayout,
    tags,
    owners,
    me,
}: {
    q: string;
    setQ: (q: string) => void;
    filter: Filter;
    setFilter: (f: Filter) => void;
    /** Set while a filter is on. */
    clear?: () => void;
    layout: 'grid' | 'list';
    setLayout: (v: 'grid' | 'list') => void;
    tags: string[];
    owners: Record<string, string>;
    me: string;
}) {
    const t = useT();
    const sel = (
        id: 'kind' | 'tag' | 'owner',
        all: string,
        items: [string, string][],
    ) => (
        <Select
            value={filter[id] || ALL}
            onValueChange={(v) =>
                setFilter({ ...filter, [id]: v === ALL ? '' : v })
            }
        >
            <SelectTrigger
                className="h-9 w-36"
                aria-label={t(`library.filters.${id}`)}
                data-testid={`library-filter-${id}`}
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
    return (
        <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-52 flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('library.filters.search')}
                    aria-label={t('library.filters.search')}
                    className="pl-8"
                    data-testid="library-search"
                />
            </div>
            {sel(
                'kind',
                t('library.filters.allKinds'),
                KINDS.map((k) => [k, t(`library.kinds.${k}`)]),
            )}
            {tags.length > 0 &&
                sel(
                    'tag',
                    t('library.filters.allTags'),
                    tags.map((x) => [x, `#${x}`]),
                )}
            {Object.keys(owners).length > 1 &&
                sel(
                    'owner',
                    t('library.filters.allOwners'),
                    Object.entries(owners).map(([id, n]) => [
                        id,
                        id === me ? t('library.filters.mine') : n,
                    ]),
                )}
            {clear && (
                <Button variant="ghost" size="sm" onClick={clear}>
                    {t('library.filters.clear')}
                </Button>
            )}
            <Segmented
                value={layout}
                onValueChange={setLayout}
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
    bulk,
}: {
    rows: MediaAsset[];
    menu: (a: MediaAsset) => React.ReactNode;
    onOpen: (a: MediaAsset) => void;
    bulk?: (ids: string[], clear: () => void) => React.ReactNode;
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
            selectable={!!bulk}
            bulkActions={bulk}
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
