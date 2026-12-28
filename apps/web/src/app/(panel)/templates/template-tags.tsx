'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PencilLine, Plus, Tags, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Segmented } from '@/components/ui/segmented';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import { fold } from '@/i18n/text';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas, Template } from '@/lib/types';
import { TAG_COLORS, TagChip, TagDot } from '../contacts/tag-chip';
import {
    deleteTemplateTagAction,
    saveTemplateTagAction,
    setTemplateTagsAction,
} from './actions';

type Tag = Schemas['TemplateTag'];

/** The workspace's template tags: create, rename, recolour, delete. */
export function ManageTemplateTags({ tags }: { tags: Tag[] }) {
    const t = useT();
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" data-testid="manage-template-tags">
                    <Tags /> {t('templates.tags.manage')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('templates.tags.manage')}</DialogTitle>
                    <DialogDescription>
                        {t('templates.tags.hint')}
                    </DialogDescription>
                </DialogHeader>
                <TagList tags={tags} />
            </DialogContent>
        </Dialog>
    );
}

function TagList({ tags }: { tags: Tag[] }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    /** The tag being changed; "new" for one being created. */
    const [editing, setEditing] = useState<string | null>(
        tags.length === 0 ? 'new' : null,
    );
    const [busy, start] = useTransition();
    const remove = async (tag: Tag) => {
        if (
            !(await ask({
                title: t('templates.tags.deleteTitle', { name: tag.name }),
                description: t('templates.tags.deleteText'),
                confirmLabel: t('common.delete'),
                destructive: true,
            }))
        )
            return;
        start(async () => {
            if (notify(await deleteTemplateTagAction(tag.id))) router.refresh();
        });
    };
    return (
        <div className="space-y-3">
            {tags.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('templates.tags.none')}
                </p>
            )}
            <ul className="max-h-[50vh] divide-y overflow-y-auto">
                {tags.map((tag) => (
                    <li key={tag.id} className="py-1.5" data-testid="tag-row">
                        {editing === tag.id ? (
                            <TagForm
                                tag={tag}
                                tags={tags}
                                onDone={() => setEditing(null)}
                            />
                        ) : (
                            <div className="flex items-center gap-2">
                                <TagDot color={tag.color} />
                                <span className="min-w-0 flex-1 truncate text-sm">
                                    {tag.name}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {t('templates.tags.used', {
                                        count: tag.template_count,
                                    })}
                                </span>
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    disabled={busy}
                                    aria-label={t('templates.tags.editNamed', {
                                        name: tag.name,
                                    })}
                                    onClick={() => setEditing(tag.id)}
                                >
                                    <PencilLine />
                                </Button>
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    disabled={busy}
                                    aria-label={t(
                                        'templates.tags.deleteNamed',
                                        { name: tag.name },
                                    )}
                                    onClick={() => void remove(tag)}
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            {editing === 'new' ? (
                <TagForm tags={tags} onDone={() => setEditing(null)} />
            ) : (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing('new')}
                >
                    <Plus /> {t('templates.tags.new')}
                </Button>
            )}
        </div>
    );
}

function TagForm({
    tag,
    tags,
    onDone,
}: {
    tag?: Tag;
    tags: Tag[];
    onDone: (saved?: Tag) => void;
}) {
    const t = useT();
    const router = useRouter();
    const [name, setName] = useState(tag?.name ?? '');
    const [color, setColor] = useState(
        tag && tag.color in TAG_COLORS ? tag.color : 'gray',
    );
    const [error, setError] = useState('');
    const [busy, start] = useTransition();
    const same = tags.find(
        (x) => x.id !== tag?.id && fold(x.name) === fold(name.trim()),
    );
    const problem = same
        ? t('contacts.tags.exists', { name: same.name })
        : error;
    return (
        <form
            className="space-y-3 rounded-lg border p-3"
            data-testid="template-tag-form"
            onSubmit={(e) => {
                e.preventDefault();
                // In the detail's popover the page has no form around it,
                // but React still bubbles the event through portals.
                e.stopPropagation();
                if (!name.trim() || same) return;
                start(async () => {
                    const r = await saveTemplateTagAction(tag?.id ?? null, {
                        name: name.trim(),
                        color,
                    });
                    if (!r.ok) {
                        setError(
                            Object.values(r.fieldErrors ?? {})[0] ?? r.message,
                        );
                        return;
                    }
                    notify(r);
                    router.refresh();
                    onDone(r.data);
                });
            }}
        >
            <Input
                autoFocus
                aria-label={t('contacts.fields.name')}
                placeholder={t('contacts.fields.name')}
                maxLength={60}
                value={name}
                aria-invalid={!!problem || undefined}
                onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                }}
            />
            {problem && (
                <p role="alert" className="text-sm text-destructive">
                    {problem}
                </p>
            )}
            <Segmented
                aria-label={t('contacts.tags.colour')}
                value={color}
                onValueChange={setColor}
                options={Object.keys(TAG_COLORS).map((c) => ({
                    value: c,
                    label: t(`contacts.tags.colors.${c}` as MessageKey),
                    icon: <TagDot color={c} />,
                }))}
            />
            <div className="flex justify-end gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onDone()}
                >
                    {t('common.cancel')}
                </Button>
                <Button
                    type="submit"
                    size="sm"
                    disabled={busy || !name.trim() || !!same}
                >
                    {busy && <Spinner />} {t('common.save')}
                </Button>
            </div>
        </form>
    );
}

/** A template's tags; members who manage templates choose them here. */
export function TemplateTags({
    template,
    tags,
    manage,
    onChanged,
}: {
    template: Template;
    tags: Tag[];
    manage: boolean;
    onChanged: () => void;
}) {
    const t = useT();
    const own = template.tags ?? [];
    const [open, setOpen] = useState(false);
    const [ids, setIds] = useState<string[]>([]);
    const [adding, setAdding] = useState(false);
    const [busy, start] = useTransition();
    const save = () =>
        start(async () => {
            if (notify(await setTemplateTagsAction(template.id, ids))) {
                setOpen(false);
                onChanged();
            }
        });
    return (
        <div
            className="flex flex-wrap items-center gap-1.5"
            data-testid="template-tags"
        >
            {own.map((x) => (
                <TagChip key={x.id} name={x.name} color={x.color} />
            ))}
            {own.length === 0 && !manage && (
                <span className="text-muted-foreground">
                    {t('templates.tags.none')}
                </span>
            )}
            {manage && (
                <Popover
                    open={open}
                    onOpenChange={(o) => {
                        setOpen(o);
                        setAdding(false);
                        if (o) setIds(own.map((x) => x.id));
                    }}
                >
                    <PopoverTrigger asChild>
                        <Button size="sm" variant="ghost">
                            <Tags /> {t('templates.tags.edit')}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="space-y-3">
                        {tags.length > 0 && (
                            <ul className="max-h-60 space-y-1 overflow-y-auto">
                                {tags.map((x) => (
                                    <li key={x.id}>
                                        <label className="flex items-center gap-2 py-0.5 text-sm">
                                            <Checkbox
                                                checked={ids.includes(x.id)}
                                                onCheckedChange={(on) =>
                                                    setIds((p) =>
                                                        on
                                                            ? [...p, x.id]
                                                            : p.filter(
                                                                  (y) =>
                                                                      y !==
                                                                      x.id,
                                                              ),
                                                    )
                                                }
                                            />
                                            <TagDot color={x.color} />
                                            <span className="min-w-0 truncate">
                                                {x.name}
                                            </span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {adding || tags.length === 0 ? (
                            <TagForm
                                tags={tags}
                                onDone={(saved) => {
                                    setAdding(false);
                                    if (saved) setIds((p) => [...p, saved.id]);
                                }}
                            />
                        ) : (
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setAdding(true)}
                            >
                                <Plus /> {t('templates.tags.new')}
                            </Button>
                        )}
                        {!adding && tags.length > 0 && (
                            <Button
                                size="sm"
                                className="w-full"
                                disabled={busy}
                                onClick={save}
                            >
                                {busy && <Spinner />} {t('common.save')}
                            </Button>
                        )}
                    </PopoverContent>
                </Popover>
            )}
        </div>
    );
}
