'use client';

import { useRef, useState, useTransition } from 'react';
import { useConfirm } from '@/components/confirm';
import { Paperclip, Pencil, Plus, Trash2, X, Zap } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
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
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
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
import { Textarea } from '@/components/ui/textarea';
import { useOpenRecordFromQuery } from '@/hooks/use-open-from-query';
import { useT } from '@/i18n/client';
import {
    QUICK_REPLY_VARIABLES,
    normalizeShortcut,
    quickReplyParts,
    renderQuickReply,
    unknownVariables,
} from '@/lib/quick-replies';
import { changedFields } from '@/lib/changed-fields';
import type { QuickReply } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    createQuickReplyAction,
    deleteQuickReplyAction,
    updateQuickReplyAction,
    type QuickReplyForm,
} from './actions';

const MAX_BODY = 4096;
const MAX_TITLE = 120;
/** Characters as the server counts them. */
const len = (s: string) => [...s].length;

const EMPTY: QuickReplyForm = {
    shortcut: '',
    title: '',
    body: '',
    media_asset_id: '',
};

/** The team's quick replies: a table, and a side sheet to add or change one. */
export function QuickRepliesManager({
    replies,
    canManage,
    agentName,
}: {
    replies: QuickReply[];
    /** The reader's name, for the preview. */
    agentName: string;
    canManage: boolean;
}) {
    const t = useT();
    const [pending, startTransition] = useTransition();
    // The reply a dialog shows stays set while the dialog animates out.
    const [editFor, setEditFor] = useState<QuickReply | null>(null);
    const [editing, setEditing] = useState(false);
    const ask = useConfirm();
    const [form, setForm] = useState<QuickReplyForm>(EMPTY);
    // What the form was opened with: only what differs is saved.
    const [opened, setOpened] = useState<QuickReplyForm>(EMPTY);
    const [assetName, setAssetName] = useState('');
    const [highlight, setHighlight] = useState<string>();
    const bodyRef = useRef<HTMLTextAreaElement>(null);
    const formatDateTime = useFormatDateTime();
    const [confirm, setConfirm] = useState<QuickReply | null>(null);
    const set = <K extends keyof QuickReplyForm>(k: K, v: QuickReplyForm[K]) =>
        setForm((f) => ({ ...f, [k]: v }));

    /** Puts a variable where the cursor is in the text. */
    const insert = (text: string) => {
        const el = bodyRef.current;
        const from = el?.selectionStart ?? form.body.length;
        const to = el?.selectionEnd ?? from;
        const body = form.body.slice(0, from) + text + form.body.slice(to);
        if (body.length > MAX_BODY) return;
        set('body', body);
        requestAnimationFrame(() => {
            el?.focus();
            el?.setSelectionRange(from + text.length, from + text.length);
        });
    };

    const open = (r: QuickReply | null) => {
        setEditFor(r);
        setAssetName('');
        const start = r
            ? {
                  shortcut: r.shortcut,
                  title: r.title,
                  body: r.body,
                  media_asset_id: r.media_asset_id ?? '',
              }
            : EMPTY;
        setForm(start);
        setOpened(start);
        setEditing(true);
    };
    // Search results link here with ?id=…: the reply opens for who may
    // change it, and is marked in the table for everybody else.
    useOpenRecordFromQuery<QuickReply>(
        (id) => replies.find((r) => r.id === id),
        (r) => (canManage ? open(r) : setHighlight(r.id)),
    );
    const save = () =>
        startTransition(async () => {
            const patch = changedFields(opened, {
                ...form,
                shortcut: form.shortcut.trim(),
                title: form.title.trim(),
            });
            if (editFor && Object.keys(patch).length === 0) {
                setEditing(false);
                return;
            }
            const r = editFor
                ? await updateQuickReplyAction(editFor.id, patch)
                : await createQuickReplyAction(form);
            if (notify(r)) setEditing(false);
        });
    const unknown = unknownVariables(form.body);
    const canSave =
        form.shortcut.trim() !== '' &&
        form.body.trim() !== '' &&
        unknown.length === 0 &&
        len(form.title) <= MAX_TITLE &&
        len(form.body) <= MAX_BODY;

    return (
        <>
            {!canManage && (
                <p className="mb-4 text-sm text-muted-foreground">
                    {t('quickReplies.readOnly')}
                </p>
            )}
            <ClientDataTable
                rows={replies}
                rowId={(r) => r.id}
                rowTestId="quick-reply-row"
                storageKey="quick-replies"
                initialSort="shortcut"
                highlightId={highlight}
                searchText={(r) => `/${r.shortcut} ${r.title} ${r.body}`}
                searchPlaceholder={t('table.search')}
                onRowClick={canManage ? open : undefined}
                toolbar={
                    canManage && (
                        <Button
                            type="button"
                            className="ml-auto"
                            data-testid="quick-reply-add"
                            onClick={() => open(null)}
                        >
                            <Plus /> {t('quickReplies.add')}
                        </Button>
                    )
                }
                empty={
                    <Empty className="py-12">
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
                }
                noMatch={
                    <p className="p-8 text-center text-sm text-muted-foreground">
                        {t('table.noMatch')}
                    </p>
                }
                columns={[
                    {
                        id: 'shortcut',
                        header: t('quickReplies.shortcut'),
                        hideable: false,
                        sortValue: (r) => r.shortcut,
                        cell: (r) => (
                            <span className="font-medium whitespace-nowrap text-primary">
                                /{r.shortcut}
                            </span>
                        ),
                    },
                    {
                        id: 'title',
                        header: t('quickReplies.titleField'),
                        sortValue: (r) => r.title,
                        cell: (r) => (
                            <span
                                className="block max-w-56 truncate text-sm"
                                title={r.title}
                            >
                                {r.title !== r.shortcut ? r.title : '—'}
                            </span>
                        ),
                    },
                    {
                        id: 'body',
                        header: t('quickReplies.body'),
                        cell: (r) => (
                            <span className="line-clamp-2 max-w-md text-sm whitespace-pre-line text-muted-foreground">
                                {r.media_asset_id && (
                                    <Paperclip
                                        className="mr-1 inline size-3.5"
                                        aria-label={t(
                                            'quickReplies.attachment',
                                        )}
                                    />
                                )}
                                {r.body}
                            </span>
                        ),
                    },
                    {
                        id: 'updated',
                        header: t('quickReplies.updated'),
                        sortValue: (r) => r.updated_at,
                        cell: (r) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {formatDateTime(r.updated_at)}
                            </span>
                        ),
                    },
                ]}
                rowActions={
                    canManage
                        ? (r) => (
                              <div className="flex justify-end gap-1">
                                  <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      aria-label={`${t('quickReplies.edit')}: /${r.shortcut}`}
                                      onClick={() => open(r)}
                                  >
                                      <Pencil />
                                  </Button>
                                  <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      aria-label={`${t('quickReplies.remove')}: /${r.shortcut}`}
                                      onClick={() => setConfirm(r)}
                                  >
                                      <Trash2 />
                                  </Button>
                              </div>
                          )
                        : undefined
                }
                rowMenu={
                    canManage
                        ? (r) => [
                              [
                                  {
                                      id: 'edit',
                                      label: t('quickReplies.edit'),
                                      icon: Pencil,
                                      run: () => open(r),
                                  },
                              ],
                              [
                                  {
                                      id: 'delete',
                                      label: t('quickReplies.remove'),
                                      icon: Trash2,
                                      danger: true,
                                      run: () => setConfirm(r),
                                  },
                              ],
                          ]
                        : undefined
                }
            />

            <Sheet
                modal
                open={editing}
                onOpenChange={(o) => {
                    if (o || JSON.stringify(form) === JSON.stringify(opened)) {
                        setEditing(o);
                        return;
                    }
                    void ask({
                        title: t('settingsNav.unsavedTitle'),
                        description: t('settingsNav.unsavedBody'),
                        confirmLabel: t('settingsNav.leave'),
                        destructive: true,
                    }).then((yes) => yes && setEditing(false));
                }}
            >
                <SheetContent className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
                    <SheetHeader className="border-b pr-12">
                        <SheetTitle className="text-lg font-semibold">
                            {editFor
                                ? t('quickReplies.edit')
                                : t('quickReplies.create')}
                        </SheetTitle>
                        <SheetDescription>
                            {t('quickReplies.description')}
                        </SheetDescription>
                    </SheetHeader>
                    <form
                        className="flex min-h-0 flex-1 flex-col"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (canSave) save();
                        }}
                    >
                        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                            <div className="grid items-start gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="quick-reply-shortcut">
                                        {t('quickReplies.shortcut')}
                                    </Label>
                                    <div className="relative">
                                        <span
                                            aria-hidden
                                            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                                        >
                                            /
                                        </span>
                                        <Input
                                            id="quick-reply-shortcut"
                                            className="pl-6"
                                            value={form.shortcut}
                                            maxLength={32}
                                            autoCapitalize="none"
                                            autoCorrect="off"
                                            onChange={(e) =>
                                                set(
                                                    'shortcut',
                                                    normalizeShortcut(
                                                        e.target.value,
                                                    ),
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="quick-reply-title">
                                        {t('quickReplies.titleField')}
                                    </Label>
                                    <Input
                                        id="quick-reply-title"
                                        value={form.title}
                                        aria-invalid={
                                            len(form.title) > MAX_TITLE ||
                                            undefined
                                        }
                                        aria-describedby="quick-reply-title-count"
                                        onChange={(e) =>
                                            set('title', e.target.value)
                                        }
                                    />
                                    <LengthNote
                                        id="quick-reply-title-count"
                                        value={form.title}
                                        max={MAX_TITLE}
                                    />
                                </div>
                                <p className="text-xs text-muted-foreground sm:col-span-2">
                                    {t('quickReplies.shortcutHint')}
                                </p>
                            </div>
                            <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Label htmlFor="quick-reply-body">
                                        {t('quickReplies.body')}
                                    </Label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {QUICK_REPLY_VARIABLES.map((x) => (
                                            <Button
                                                key={x}
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-7 text-xs"
                                                onClick={() => insert(x)}
                                            >
                                                <Plus />
                                                {t(
                                                    x === '{{contact.name}}'
                                                        ? 'quickReplies.contactName'
                                                        : 'quickReplies.agentName',
                                                )}
                                            </Button>
                                        ))}
                                    </div>
                                </div>
                                <Textarea
                                    id="quick-reply-body"
                                    ref={bodyRef}
                                    rows={7}
                                    value={form.body}
                                    aria-invalid={
                                        unknown.length > 0 ||
                                        len(form.body) > MAX_BODY ||
                                        undefined
                                    }
                                    aria-describedby={
                                        unknown.length > 0
                                            ? 'quick-reply-body-error'
                                            : undefined
                                    }
                                    onChange={(e) =>
                                        set('body', e.target.value)
                                    }
                                />
                                {unknown.length > 0 && (
                                    <p
                                        id="quick-reply-body-error"
                                        role="alert"
                                        className="text-sm text-destructive"
                                    >
                                        {t('quickReplies.unknownVariable', {
                                            names: unknown.join(', '),
                                        })}
                                    </p>
                                )}
                                <LengthNote
                                    value={form.body}
                                    max={MAX_BODY}
                                    always
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>{t('quickReplies.attachment')}</Label>
                                {form.media_asset_id ? (
                                    <div className="flex items-center gap-2 rounded-md border p-2 text-sm">
                                        <Paperclip className="size-4" />
                                        <span className="min-w-0 flex-1 truncate">
                                            {assetName ||
                                                t('quickReplies.attached')}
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
                            <div className="space-y-1.5">
                                <p className="text-sm font-medium">
                                    {t('quickReplies.preview')}
                                </p>
                                <div className="rounded-xl border bg-muted/40 p-4">
                                    <div
                                        className="ml-auto w-fit max-w-[85%] rounded-xl rounded-tr-sm bg-primary/10 px-3 py-2 text-sm break-words whitespace-pre-line"
                                        data-testid="quick-reply-preview"
                                    >
                                        {form.media_asset_id && (
                                            <span className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                                <Paperclip className="size-3.5" />
                                                {assetName ||
                                                    t('quickReplies.attached')}
                                            </span>
                                        )}
                                        {quickReplyParts(
                                            renderQuickReply(
                                                form.body,
                                                t('quickReplies.sampleContact'),
                                                agentName,
                                            ) || '…',
                                        ).map((p, i) =>
                                            p.unknown ? (
                                                <mark
                                                    key={i}
                                                    className="rounded-sm bg-destructive/15 px-0.5 text-destructive"
                                                >
                                                    {p.text}
                                                </mark>
                                            ) : (
                                                p.text
                                            ),
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <footer className="flex justify-end gap-2 border-t bg-muted/30 p-4">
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
                        </footer>
                    </form>
                </SheetContent>
            </Sheet>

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
        </>
    );
}

/**
 * How long a limited text is. Nothing is cut off while typing or pasting:
 * too much is said in red, and always shows where the count matters.
 */
function LengthNote({
    id,
    value,
    max,
    always = false,
}: {
    id?: string;
    value: string;
    max: number;
    always?: boolean;
}) {
    const t = useT();
    const n = len(value);
    const over = n > max;
    if (!always && !over) return null;
    return (
        <p
            id={id}
            role={over ? 'alert' : undefined}
            className={cn(
                'text-right text-xs text-muted-foreground tabular-nums',
                over && 'text-destructive',
            )}
        >
            {over && <>{t('templates.validation.max', { max })} </>}
            {n} / {max}
        </p>
    );
}
