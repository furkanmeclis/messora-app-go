'use client';

import { useEffect, useState, useTransition } from 'react';
import { Copy, Download, FolderInput, Trash2 } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { AssetThumb } from '@/components/media-library/shared';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { libraryPreviewSrc } from '@/lib/media-url';
import { parseTags, type FolderLike } from '@/lib/media-library';
import { formatBytes } from '@/lib/plan';
import type { MediaAsset, MediaAssetDetail } from '@/lib/types';
import {
    deleteAssetAction,
    getAssetAction,
    updateAssetAction,
} from './actions';
import { FolderSelect } from './folders';

/** A file's preview, details and where it is used. */
export function DetailSheet({
    id,
    rename,
    onClose,
    mayEdit,
    me,
    folders,
    onSaved,
    onNewFolder,
    onCopyLink,
    onDelete,
}: {
    id: string | null;
    /** Opened to change the name: it is selected at once. */
    rename: boolean;
    onClose: () => void;
    mayEdit: (a: MediaAsset) => boolean;
    me: string;
    folders: FolderLike[];
    onSaved: (a: MediaAsset) => void;
    /** Asks for a new folder; answers with its path. */
    onNewFolder: () => Promise<string | null>;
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

    // Another file: its old details go at once, the new ones load below.
    if (id !== loadedFor) {
        setLoadedFor(id);
        if (id) setDetail(null);
    }
    useEffect(() => {
        if (!id) return;
        let current = true;
        void getAssetAction(id).then((r) => {
            if (!current || !notify(r)) return;
            setDetail(r.data);
            setForm({
                name: r.data.name,
                folder: r.data.folder,
                tags: r.data.tags.join(', '),
            });
        });
        return () => {
            current = false;
        };
    }, [id]);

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
                                    autoFocus={rename}
                                    onFocus={(e) => rename && e.target.select()}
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
                                    <FolderSelect
                                        id="asset-folder"
                                        value={form.folder}
                                        disabled={!editable}
                                        folders={folders}
                                        onChange={(folder) =>
                                            setForm((f) => ({ ...f, folder }))
                                        }
                                        onNew={onNewFolder}
                                    />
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
                <a href={src} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a streamed private file */}
                    <img
                        src={libraryPreviewSrc(a.id)}
                        alt={a.name}
                        className="max-h-80 w-full object-contain"
                    />
                </a>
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

/** Deletes a file; names what still sends it first. */
export function DeleteDialog({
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
