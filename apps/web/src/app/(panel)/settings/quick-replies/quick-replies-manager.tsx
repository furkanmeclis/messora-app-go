'use client';

import { useState, useTransition } from 'react';
import { Paperclip, Pencil, Plus, Trash2, X, Zap } from 'lucide-react';
import { notify } from '@/components/notify';
import { MediaLibraryPicker } from '@/components/media-library/picker';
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
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useOpenRecordFromQuery } from '@/hooks/use-open-from-query';
import { useT } from '@/i18n/client';
import { QUICK_REPLY_VARIABLES, normalizeShortcut } from '@/lib/quick-replies';
import type { QuickReply } from '@/lib/types';
import {
    createQuickReplyAction,
    deleteQuickReplyAction,
    updateQuickReplyAction,
    type QuickReplyForm,
} from './actions';

const EMPTY: QuickReplyForm = {
    shortcut: '',
    title: '',
    body: '',
    media_asset_id: '',
};

/** The team's quick replies: a list, and a dialog to add or change one. */
export function QuickRepliesManager({
    replies,
    canManage,
}: {
    replies: QuickReply[];
    canManage: boolean;
}) {
    const t = useT();
    const [pending, startTransition] = useTransition();
    // The reply a dialog shows stays set while the dialog animates out.
    const [editFor, setEditFor] = useState<QuickReply | null>(null);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState<QuickReplyForm>(EMPTY);
    const [assetName, setAssetName] = useState('');
    const [confirm, setConfirm] = useState<QuickReply | null>(null);
    const set = <K extends keyof QuickReplyForm>(k: K, v: QuickReplyForm[K]) =>
        setForm((f) => ({ ...f, [k]: v }));

    const open = (r: QuickReply | null) => {
        setEditFor(r);
        setAssetName('');
        setForm(
            r
                ? {
                      shortcut: r.shortcut,
                      title: r.title,
                      body: r.body,
                      media_asset_id: r.media_asset_id ?? '',
                  }
                : EMPTY,
        );
        setEditing(true);
    };
    // Search results link here with ?id=…: the reply opens for who may
    // change it, and is scrolled to for everybody else.
    useOpenRecordFromQuery<QuickReply>(
        (id) => replies.find((r) => r.id === id),
        (r) =>
            canManage
                ? open(r)
                : document
                      .getElementById(r.id)
                      ?.scrollIntoView({ block: 'center' }),
    );
    const save = () =>
        startTransition(async () => {
            const r = editFor
                ? await updateQuickReplyAction(editFor.id, form)
                : await createQuickReplyAction(form);
            if (notify(r)) setEditing(false);
        });
    const canSave = form.shortcut.trim() !== '' && form.body.trim() !== '';

    return (
        <div className="space-y-4">
            {!canManage && (
                <p className="text-sm text-muted-foreground">
                    {t('quickReplies.readOnly')}
                </p>
            )}
            {canManage && (
                <Button
                    type="button"
                    data-testid="quick-reply-add"
                    onClick={() => open(null)}
                >
                    <Plus /> {t('quickReplies.add')}
                </Button>
            )}
            {replies.length === 0 ? (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <Zap />
                        </EmptyMedia>
                        <EmptyTitle>{t('quickReplies.empty')}</EmptyTitle>
                        <EmptyDescription>
                            {t('quickReplies.emptyHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            ) : (
                <ul className="divide-y rounded-xl border">
                    {replies.map((r) => (
                        <li
                            key={r.id}
                            id={r.id}
                            data-testid={`quick-reply-${r.shortcut}`}
                            className="flex items-start gap-3 p-3"
                        >
                            <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-sm font-medium">
                                    <span className="text-primary">
                                        /{r.shortcut}
                                    </span>{' '}
                                    <span className="text-muted-foreground">
                                        {r.title !== r.shortcut ? r.title : ''}
                                    </span>
                                    {r.media_asset_id && (
                                        <Paperclip
                                            className="ml-1 inline size-3.5 text-muted-foreground"
                                            aria-label={t(
                                                'quickReplies.attachment',
                                            )}
                                        />
                                    )}
                                </p>
                                <p className="line-clamp-2 text-sm whitespace-pre-line text-muted-foreground">
                                    {r.body}
                                </p>
                            </div>
                            {canManage && (
                                <div className="flex shrink-0 gap-1">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t('quickReplies.edit')}
                                        onClick={() => open(r)}
                                    >
                                        <Pencil />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t('quickReplies.remove')}
                                        onClick={() => setConfirm(r)}
                                    >
                                        <Trash2 />
                                    </Button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            <Dialog open={editing} onOpenChange={setEditing}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {editFor
                                ? t('quickReplies.edit')
                                : t('quickReplies.create')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('quickReplies.bodyHint', {
                                vars: QUICK_REPLY_VARIABLES.join(', '),
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-3"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (canSave) save();
                        }}
                    >
                        <div className="space-y-1.5">
                            <Label htmlFor="quick-reply-shortcut">
                                {t('quickReplies.shortcut')}
                            </Label>
                            <Input
                                id="quick-reply-shortcut"
                                value={form.shortcut}
                                maxLength={32}
                                autoCapitalize="none"
                                autoCorrect="off"
                                onChange={(e) =>
                                    set(
                                        'shortcut',
                                        normalizeShortcut(e.target.value),
                                    )
                                }
                            />
                            <p className="text-xs text-muted-foreground">
                                {t('quickReplies.shortcutHint')}
                            </p>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="quick-reply-title">
                                {t('quickReplies.titleField')}
                            </Label>
                            <Input
                                id="quick-reply-title"
                                value={form.title}
                                maxLength={120}
                                onChange={(e) => set('title', e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="quick-reply-body">
                                {t('quickReplies.body')}
                            </Label>
                            <Textarea
                                id="quick-reply-body"
                                rows={5}
                                value={form.body}
                                maxLength={4096}
                                onChange={(e) => set('body', e.target.value)}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>{t('quickReplies.attachment')}</Label>
                            {form.media_asset_id ? (
                                <div className="flex items-center gap-2 rounded-md border p-2 text-sm">
                                    <Paperclip className="size-4" />
                                    <span className="min-w-0 flex-1 truncate">
                                        {assetName || form.media_asset_id}
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => {
                                            set('media_asset_id', '');
                                            setAssetName('');
                                        }}
                                    >
                                        <X /> {t('params.media.remove')}
                                    </Button>
                                </div>
                            ) : (
                                <MediaLibraryPicker
                                    kinds={[
                                        'image',
                                        'video',
                                        'document',
                                        'audio',
                                    ]}
                                    testId="quick-reply-asset-picker"
                                    onAsset={(a) => {
                                        setAssetName(a.name);
                                        set('media_asset_id', a.id);
                                    }}
                                />
                            )}
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditing(false)}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                data-testid="quick-reply-save"
                                disabled={pending || !canSave}
                            >
                                {pending && <Spinner />} {t('common.save')}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <AlertDialog
                open={confirm !== null}
                onOpenChange={(o) => !o && setConfirm(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {t('quickReplies.deleteTitle')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t('quickReplies.deleteBody', {
                                shortcut: confirm?.shortcut ?? '',
                            })}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            {t('common.cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            variant="destructive"
                            onClick={() => {
                                if (!confirm) return;
                                const id = confirm.id;
                                startTransition(async () => {
                                    notify(await deleteQuickReplyAction(id));
                                });
                            }}
                        >
                            {t('quickReplies.remove')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
