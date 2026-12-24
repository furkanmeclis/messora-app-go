'use client';

import { useMemo, useState, useTransition } from 'react';
import {
    ChevronRight,
    Folder,
    FolderInput,
    FolderOpen,
    FolderPlus,
    MoreHorizontal,
    Pencil,
    Trash2,
} from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import {
    folderName,
    folderNameProblem,
    inFolder,
    joinFolder,
    parentFolder,
    type FolderLike,
} from '@/lib/media-library';
import { cn } from '@/lib/utils';
import { createFolderAction, renameFolderAction } from './actions';

/** The drag type of library files moved onto a folder. */
export const ASSET_DRAG = 'application/x-messora-assets';

/** Props that let a folder take dragged library files. */
export function useFolderDrop(onDropAssets?: (ids: string[]) => void) {
    const [over, setOver] = useState(false);
    if (!onDropAssets) return { over: false, props: {} };
    const ours = (e: React.DragEvent) =>
        e.dataTransfer.types.includes(ASSET_DRAG);
    return {
        over,
        props: {
            onDragOver: (e: React.DragEvent) => {
                if (!ours(e)) return;
                e.preventDefault();
                e.stopPropagation();
                setOver(true);
            },
            onDragLeave: () => setOver(false),
            onDrop: (e: React.DragEvent) => {
                setOver(false);
                if (!ours(e)) return;
                e.preventDefault();
                e.stopPropagation();
                onDropAssets(
                    e.dataTransfer
                        .getData(ASSET_DRAG)
                        .split(',')
                        .filter(Boolean),
                );
            },
        },
    };
}

const TOP = '__top';

/** Chooses one of the existing folders, or a new one. */
export function FolderSelect({
    id,
    value,
    folders,
    disabled,
    onChange,
    onNew,
    exclude,
}: {
    id: string;
    value: string;
    folders: FolderLike[];
    disabled?: boolean;
    onChange: (path: string) => void;
    onNew?: () => Promise<string | null>;
    /** A folder that cannot be chosen, with all it holds. */
    exclude?: string;
}) {
    const t = useT();
    const list = exclude
        ? folders.filter((f) => !inFolder(f.path, exclude))
        : folders;
    // A folder of a file the list does not know yet stays selectable.
    const known = !value || list.some((f) => f.path === value);
    return (
        <div className="flex gap-2">
            <Select
                value={value || TOP}
                disabled={disabled}
                onValueChange={(v) => onChange(v === TOP ? '' : v)}
            >
                <SelectTrigger
                    id={id}
                    className="w-full min-w-0 flex-1"
                    data-testid={`${id}-select`}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value={TOP}>{t('library.noFolder')}</SelectItem>
                    {!known && <SelectItem value={value}>{value}</SelectItem>}
                    {list.map((f) => (
                        <SelectItem key={f.path} value={f.path}>
                            {f.path.split('/').join(' / ')}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            {onNew && !disabled && (
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t('library.folders.new')}
                    title={t('library.folders.new')}
                    onClick={async () => {
                        const path = await onNew();
                        if (path) onChange(path);
                    }}
                >
                    <FolderPlus />
                </Button>
            )}
        </div>
    );
}

/** What the folder name dialog does. */
export type FolderEdit =
    | { mode: 'new'; parent: string; done?: (path: string | null) => void }
    | { mode: 'rename'; folder: FolderLike };

/** Names a new folder, or gives one another name. */
export function FolderNameDialog({
    edit,
    folders,
    onClose,
    onSaved,
}: {
    edit: FolderEdit | null;
    folders: FolderLike[];
    onClose: () => void;
    onSaved: (path: string, before?: string) => void;
}) {
    const t = useT();
    const [shown, setShown] = useState<FolderEdit | null>(null);
    const [name, setName] = useState('');
    const [pending, start] = useTransition();
    if (edit && edit !== shown) {
        setShown(edit);
        setName(edit.mode === 'rename' ? folderName(edit.folder.path) : '');
    }
    const before = shown?.mode === 'rename' ? shown.folder.path : undefined;
    const parent =
        shown?.mode === 'new' ? shown.parent : parentFolder(before ?? '');
    const problem = folderNameProblem(name, parent, folders, before);
    const close = (path: string | null) => {
        if (edit?.mode === 'new') edit.done?.(path);
        onClose();
        setShown(null);
    };
    const save = () =>
        start(async () => {
            const path = joinFolder(parent, name.trim());
            const r = before
                ? await renameFolderAction(before, path)
                : await createFolderAction(path);
            if (notify(r)) {
                onSaved(r.data.path, before);
                close(r.data.path);
            }
        });
    return (
        <Dialog open={!!edit} onOpenChange={(o) => !o && close(null)}>
            <DialogContent className="sm:max-w-md" data-testid="folder-dialog">
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        // The dialog can stand over another form's sheet.
                        e.stopPropagation();
                        if (name.trim() && !problem && !pending) save();
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {t(
                                before
                                    ? 'library.folders.rename'
                                    : 'library.folders.new',
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            {parent
                                ? t('library.folders.inside', {
                                      folder: parent.split('/').join(' / '),
                                  })
                                : t('library.folders.atTop')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="folder-name">
                            {t('library.folders.name')}
                        </Label>
                        <Input
                            id="folder-name"
                            value={name}
                            autoFocus
                            autoComplete="off"
                            maxLength={120}
                            placeholder={t('library.folders.placeholder')}
                            aria-invalid={!!problem}
                            aria-describedby={
                                problem ? 'folder-name-problem' : undefined
                            }
                            onChange={(e) => setName(e.target.value)}
                        />
                        {problem && (
                            <p
                                id="folder-name-problem"
                                role="alert"
                                className="text-xs text-destructive"
                            >
                                {t(`library.folders.problem.${problem}`)}
                            </p>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => close(null)}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={!name.trim() || !!problem || pending}
                        >
                            {pending && <Spinner />}
                            {t(
                                before
                                    ? 'library.detail.save'
                                    : 'library.folders.create',
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Moves files, or a folder, into the chosen folder. */
export function MoveDialog({
    open,
    count,
    folder,
    from,
    folders,
    pending,
    onNewFolder,
    onMove,
    onClose,
}: {
    open: boolean;
    /** How many files move (without `folder`). */
    count: number;
    /** The folder that moves. */
    folder?: string;
    from: string;
    folders: FolderLike[];
    pending: boolean;
    onNewFolder: () => Promise<string | null>;
    onMove: (to: string) => void;
    onClose: () => void;
}) {
    const t = useT();
    const [to, setTo] = useState(from);
    const [was, setWas] = useState(open);
    if (open !== was) {
        setWas(open);
        if (open) setTo(from);
    }
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md" data-testid="move-dialog">
                <DialogHeader>
                    <DialogTitle>{t('library.actions.move')}</DialogTitle>
                    <DialogDescription>
                        {folder
                            ? t('library.folders.moveFolder', {
                                  name: folderName(folder),
                              })
                            : t('library.folders.moveFiles', { count })}
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-1.5">
                    <Label htmlFor="move-to">
                        {t('library.filters.folder')}
                    </Label>
                    <FolderSelect
                        id="move-to"
                        value={to}
                        folders={folders}
                        exclude={folder}
                        onChange={setTo}
                        onNew={onNewFolder}
                    />
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button
                        disabled={pending || to === from}
                        onClick={() => onMove(to)}
                    >
                        {pending && <Spinner />}
                        {t('library.folders.move')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** The folders of the side column; those on the way to `current` are open. */
export function FolderTree({
    folders,
    current,
    onOpen,
    onDropAssets,
}: {
    folders: FolderLike[];
    /** The open folder; null when another view is shown. */
    current: string | null;
    onOpen: (path: string) => void;
    onDropAssets?: (ids: string[], to: string) => void;
}) {
    const parents = useMemo(
        () => new Set(folders.map((f) => parentFolder(f.path))),
        [folders],
    );
    const shown = folders.filter((f) => {
        const p = parentFolder(f.path);
        return !p || (current !== null && inFolder(current, p));
    });
    return (
        <ul className="space-y-0.5" data-testid="folder-tree">
            {shown.map((f) => (
                <li key={f.path}>
                    <TreeRow
                        folder={f}
                        active={current === f.path}
                        open={current !== null && inFolder(current, f.path)}
                        nested={parents.has(f.path)}
                        onOpen={() => onOpen(f.path)}
                        onDropAssets={
                            onDropAssets && ((ids) => onDropAssets(ids, f.path))
                        }
                    />
                </li>
            ))}
        </ul>
    );
}

function TreeRow({
    folder: f,
    active,
    open,
    nested,
    onOpen,
    onDropAssets,
}: {
    folder: FolderLike;
    active: boolean;
    open: boolean;
    nested: boolean;
    onOpen: () => void;
    onDropAssets?: (ids: string[]) => void;
}) {
    const drop = useFolderDrop(onDropAssets);
    const Icon = open ? FolderOpen : Folder;
    return (
        <button
            type="button"
            onClick={onOpen}
            aria-current={active ? 'true' : undefined}
            style={{ paddingLeft: `${f.path.split('/').length * 0.75}rem` }}
            className={cn(
                'flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                active
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                drop.over &&
                    'bg-primary/15 text-foreground ring-1 ring-primary',
            )}
            {...drop.props}
        >
            <ChevronRight
                className={cn(
                    'size-3.5 shrink-0 transition-transform',
                    open && 'rotate-90',
                    !nested && 'invisible',
                )}
            />
            <Icon className="size-4 shrink-0 text-warning" />
            <span className="truncate">{folderName(f.path)}</span>
            <span className="ml-auto text-xs tabular-nums">{f.files}</span>
        </button>
    );
}

/** A folder among the files of the open one. */
export function FolderTile({
    folder: f,
    onOpen,
    onRename,
    onMove,
    onRemove,
    onDropAssets,
}: {
    folder: FolderLike;
    onOpen: () => void;
    onRename: () => void;
    onMove: () => void;
    onRemove: () => void;
    onDropAssets?: (ids: string[]) => void;
}) {
    const t = useT();
    const drop = useFolderDrop(onDropAssets);
    return (
        <div
            data-testid="library-folder"
            data-name={folderName(f.path)}
            className={cn(
                'relative flex items-center rounded-xl border bg-card transition hover:border-primary/60 hover:shadow-sm',
                drop.over && 'border-primary bg-primary/10',
            )}
            {...drop.props}
        >
            <button
                type="button"
                onClick={onOpen}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
                    <Folder className="size-5 fill-current/25" />
                </span>
                <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                        {folderName(f.path)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                        {t('library.folders.files', { count: f.files })}
                    </span>
                </span>
            </button>
            {f.can_edit && (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className="mr-1.5"
                            data-testid="folder-menu"
                            aria-label={t('library.folders.menu', {
                                name: folderName(f.path),
                            })}
                        >
                            <MoreHorizontal />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem onSelect={onRename}>
                            <Pencil /> {t('library.actions.rename')}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={onMove}>
                            <FolderInput /> {t('library.actions.move')}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            variant="destructive"
                            onSelect={onRemove}
                        >
                            <Trash2 /> {t('library.folders.remove')}
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </div>
    );
}
