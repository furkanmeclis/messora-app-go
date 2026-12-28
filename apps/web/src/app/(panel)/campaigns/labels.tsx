'use client';

import { useId, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Merge, PencilLine, Plus, Search, Tags, Trash2 } from 'lucide-react';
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
import { useNumbers, useT } from '@/i18n/client';
import { fold } from '@/i18n/text';
import type { MessageKey } from '@/i18n/translate';
import { cn } from '@/lib/utils';
import { TAG_COLORS, TagChip, TagDot } from '../contacts/tag-chip';
import {
    assignLabelsAction,
    deleteLabelAction,
    mergeLabelAction,
    saveLabelAction,
    setCampaignLabelsAction,
    type CampaignLabel,
    type CampaignLabelRef,
} from './compare-actions';

export const MAX_CAMPAIGN_LABELS = 20;

/** Colours of labels made by typing a name: each one another colour. */
const NEXT_COLORS = [
    'blue',
    'orange',
    'green',
    'violet',
    'pink',
    'teal',
    'amber',
    'red',
    'indigo',
    'cyan',
    'yellow',
];

/** Labels by group, the ones without a group last. */
export function byGroup<L extends { name: string; group: string }>(
    labels: L[],
): { group: string; labels: L[] }[] {
    const out = new Map<string, L[]>();
    for (const l of labels) out.set(l.group, [...(out.get(l.group) ?? []), l]);
    return [...out]
        .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
        .map(([group, ls]) => ({
            group,
            labels: ls.sort((a, b) => a.name.localeCompare(b.name)),
        }));
}

/** A campaign's labels as chips; `max` keeps a table row low. */
export function LabelChips({
    labels,
    max,
}: {
    labels: CampaignLabelRef[] | undefined;
    max?: number;
}) {
    const t = useT();
    if (!labels?.length) return null;
    const shown = max ? labels.slice(0, max) : labels;
    const rest = labels.slice(shown.length);
    return (
        <span
            className="flex flex-wrap items-center gap-1"
            data-testid="campaign-labels"
        >
            <span className="sr-only">{t('compare.x.labels')}: </span>
            {shown.map((l) => (
                <TagChip key={l.id} name={l.name} color={l.color} />
            ))}
            {rest.length > 0 && (
                <span
                    className="text-xs text-muted-foreground"
                    title={rest.map((l) => l.name).join(', ')}
                >
                    <span aria-hidden>+{rest.length}</span>
                    <span className="sr-only">
                        {rest.map((l) => l.name).join(', ')}
                    </span>
                </span>
            )}
        </span>
    );
}

/**
 * Chooses labels: type to search, Enter ticks the match or creates the name
 * as a new label. Checkboxes, so it works with the keyboard and a screen
 * reader without further roles.
 */
export function LabelPicker({
    labels,
    value,
    onChange,
    onCreated,
    canCreate,
    max = MAX_CAMPAIGN_LABELS,
    autoFocus,
    className,
}: {
    labels: CampaignLabel[];
    value: string[];
    onChange: (ids: string[]) => void;
    /** A label made here; the owner adds it to `labels`. */
    onCreated?: (label: CampaignLabel) => void;
    canCreate: boolean;
    max?: number;
    autoFocus?: boolean;
    className?: string;
}) {
    const t = useT();
    const [text, setText] = useState('');
    const [busy, start] = useTransition();
    const name = text.trim().replace(/\s+/g, ' ');
    const needle = fold(name);
    const matching = labels.filter((l) =>
        fold(`${l.name} ${l.group}`).includes(needle),
    );
    const exact = labels.find((l) => fold(l.name) === needle);
    const creates = canCreate && name !== '' && !exact;
    const full = value.length >= max;
    const toggle = (id: string) => {
        if (value.includes(id)) onChange(value.filter((x) => x !== id));
        else if (!full) onChange([...value, id]);
    };
    const create = () =>
        start(async () => {
            const r = await saveLabelAction(null, {
                name: name.slice(0, 60),
                color: NEXT_COLORS[labels.length % NEXT_COLORS.length]!,
            });
            if (!notify(r)) return;
            onCreated?.(r.data);
            if (!value.includes(r.data.id) && !full)
                onChange([...value, r.data.id]);
            setText('');
        });
    return (
        <div className={cn('space-y-2', className)} data-testid="label-picker">
            <div className="relative">
                <Search
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                    autoFocus={autoFocus}
                    value={text}
                    maxLength={60}
                    className="pl-8"
                    placeholder={t(
                        canCreate
                            ? 'compare.labels.search'
                            : 'compare.labels.filter',
                    )}
                    aria-label={t(
                        canCreate
                            ? 'compare.labels.search'
                            : 'compare.labels.filter',
                    )}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key !== 'Enter' || !name) return;
                        // Never submits the form around it.
                        e.preventDefault();
                        const one =
                            exact ??
                            (matching.length === 1 && !creates
                                ? matching[0]
                                : undefined);
                        if (one) {
                            toggle(one.id);
                            setText('');
                        } else if (creates && !busy) create();
                    }}
                />
            </div>
            {labels.length === 0 && !name && (
                <p className="text-sm text-muted-foreground">
                    {t(
                        canCreate
                            ? 'compare.labels.empty'
                            : 'compare.labels.none',
                    )}
                </p>
            )}
            {matching.length > 0 && (
                <div className="max-h-60 space-y-2 overflow-y-auto">
                    {byGroup(matching).map((g) => (
                        <fieldset key={g.group} className="space-y-0.5">
                            {(g.group || matching.some((l) => l.group)) && (
                                <legend className="text-xs font-medium text-muted-foreground">
                                    {g.group || t('compare.labels.noGroup')}
                                </legend>
                            )}
                            {g.labels.map((l) => (
                                <label
                                    key={l.id}
                                    className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-muted"
                                >
                                    <Checkbox
                                        checked={value.includes(l.id)}
                                        disabled={full && !value.includes(l.id)}
                                        onCheckedChange={() => toggle(l.id)}
                                    />
                                    <TagDot color={l.color} />
                                    <span className="min-w-0 flex-1 truncate">
                                        {l.name}
                                    </span>
                                    <Used n={l.campaigns} />
                                </label>
                            ))}
                        </fieldset>
                    ))}
                </div>
            )}
            {creates && (
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full justify-start"
                    disabled={busy}
                    onClick={create}
                >
                    {busy ? <Spinner /> : <Plus />}
                    <span className="truncate">
                        {t('compare.labels.create', { name })}
                    </span>
                </Button>
            )}
            {!creates && name && matching.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('compare.labels.none')}
                </p>
            )}
            {full && max === MAX_CAMPAIGN_LABELS && (
                <p className="text-xs text-muted-foreground">
                    {t('compare.labels.limit', { count: max })}
                </p>
            )}
        </div>
    );
}

function Used({ n }: { n: number }) {
    const t = useT();
    const { number } = useNumbers();
    return (
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            <span aria-hidden>{number(n)}</span>
            <span className="sr-only">
                {t('compare.labels.used', { count: n })}
            </span>
        </span>
    );
}

/** Labels made while the page's own list is still the old one. */
export function useLabelList(labels: CampaignLabel[]) {
    const [made, setMade] = useState<CampaignLabel[]>([]);
    const all = useMemo(
        () => [
            ...labels,
            ...made.filter((m) => !labels.some((l) => l.id === m.id)),
        ],
        [labels, made],
    );
    return { all, add: (l: CampaignLabel) => setMade((p) => [...p, l]) };
}

/** A campaign's labels with the button that changes them. */
export function CampaignLabels({
    campaignId,
    own,
    labels,
    canEdit,
}: {
    campaignId: string;
    own: CampaignLabelRef[] | undefined;
    labels: CampaignLabel[];
    canEdit: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const { all, add } = useLabelList(labels);
    const [open, setOpen] = useState(false);
    const [ids, setIds] = useState<string[]>([]);
    const [busy, start] = useTransition();
    if (!canEdit && !own?.length) return null;
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <LabelChips labels={own} />
            {canEdit && (
                <Popover
                    open={open}
                    onOpenChange={(o) => {
                        setOpen(o);
                        if (o) setIds((own ?? []).map((l) => l.id));
                    }}
                >
                    <PopoverTrigger asChild>
                        <Button
                            size="sm"
                            variant="ghost"
                            data-testid="edit-labels"
                        >
                            <Tags /> {t('compare.labels.edit')}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="space-y-3">
                        <LabelPicker
                            autoFocus
                            labels={all}
                            value={ids}
                            onChange={setIds}
                            onCreated={add}
                            canCreate
                        />
                        <Button
                            size="sm"
                            className="w-full"
                            disabled={busy}
                            onClick={() =>
                                start(async () => {
                                    const r = await setCampaignLabelsAction(
                                        campaignId,
                                        ids,
                                    );
                                    if (!notify(r)) return;
                                    setOpen(false);
                                    router.refresh();
                                })
                            }
                        >
                            {busy && <Spinner />} {t('common.save')}
                        </Button>
                    </PopoverContent>
                </Popover>
            )}
        </div>
    );
}

/** Adds or removes labels on the chosen campaigns. */
export function BulkLabels({
    campaigns,
    labels,
    onDone,
}: {
    campaigns: string[];
    labels: CampaignLabel[];
    onDone: () => void;
}) {
    const t = useT();
    const { all, add } = useLabelList(labels);
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState<'add' | 'remove'>('add');
    const [ids, setIds] = useState<string[]>([]);
    const [busy, start] = useTransition();
    return (
        <Popover
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (o) {
                    setIds([]);
                    setMode('add');
                }
            }}
        >
            <PopoverTrigger asChild>
                <Button size="sm" variant="outline" data-testid="bulk-labels">
                    <Tags /> {t('compare.labels.edit')}
                </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="space-y-3">
                <Segmented
                    fill
                    aria-label={t('compare.labels.edit')}
                    value={mode}
                    onValueChange={setMode}
                    options={(['add', 'remove'] as const).map((v) => ({
                        value: v,
                        label: t(`compare.labels.${v}`),
                    }))}
                />
                <LabelPicker
                    key={mode}
                    autoFocus
                    labels={all}
                    value={ids}
                    onChange={setIds}
                    onCreated={add}
                    canCreate={mode === 'add'}
                />
                <Button
                    size="sm"
                    className="w-full"
                    disabled={busy || ids.length === 0}
                    onClick={() =>
                        start(async () => {
                            const r = await assignLabelsAction(campaigns, {
                                [mode]: ids,
                            });
                            if (!notify(r)) return;
                            setOpen(false);
                            onDone();
                        })
                    }
                >
                    {busy && <Spinner />} {t('common.save')}
                </Button>
            </PopoverContent>
        </Popover>
    );
}

/** The workspace's labels: create, rename, recolour, group, merge, delete. */
export function ManageLabels({ labels }: { labels: CampaignLabel[] }) {
    const t = useT();
    return (
        <Dialog>
            <DialogTrigger asChild>
                <Button variant="outline" data-testid="manage-labels">
                    <Tags /> {t('compare.labels.manage')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('compare.labels.title')}</DialogTitle>
                    <DialogDescription>
                        {t('compare.labels.hint')}
                    </DialogDescription>
                </DialogHeader>
                <LabelList labels={labels} />
            </DialogContent>
        </Dialog>
    );
}

function LabelList({ labels }: { labels: CampaignLabel[] }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    /** What is open: "new", "edit:<id>" or "merge:<id>". */
    const [open, setOpen] = useState(labels.length === 0 ? 'new' : '');
    const [busy, start] = useTransition();
    const remove = async (l: CampaignLabel) => {
        if (
            !(await ask({
                title: t('compare.labels.deleteTitle', { name: l.name }),
                description: t('compare.labels.deleteText', {
                    count: l.campaigns,
                }),
                confirmLabel: t('common.delete'),
                destructive: true,
            }))
        )
            return;
        start(async () => {
            if (notify(await deleteLabelAction(l.id))) router.refresh();
        });
    };
    return (
        <div className="min-w-0 space-y-3">
            {labels.length > 0 && (
                <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
                    {byGroup(labels).map((g) => (
                        <section key={g.group}>
                            {(g.group || labels.some((l) => l.group)) && (
                                <h3 className="text-xs font-medium text-muted-foreground">
                                    {g.group || t('compare.labels.noGroup')}
                                </h3>
                            )}
                            <ul className="divide-y">
                                {g.labels.map((l) => (
                                    <li
                                        key={l.id}
                                        className="py-1.5"
                                        data-testid="label-row"
                                    >
                                        {open === `edit:${l.id}` ? (
                                            <LabelForm
                                                label={l}
                                                labels={labels}
                                                onDone={() => setOpen('')}
                                            />
                                        ) : open === `merge:${l.id}` ? (
                                            <MergeForm
                                                label={l}
                                                labels={labels}
                                                onDone={() => setOpen('')}
                                            />
                                        ) : (
                                            <div className="flex items-center gap-1">
                                                <TagDot color={l.color} />
                                                <span className="ml-1 min-w-0 flex-1 truncate text-sm">
                                                    {l.name}
                                                </span>
                                                <span className="mr-1 text-xs text-muted-foreground">
                                                    {t('compare.labels.used', {
                                                        count: l.campaigns,
                                                    })}
                                                </span>
                                                <Button
                                                    size="icon-sm"
                                                    variant="ghost"
                                                    disabled={busy}
                                                    aria-label={t(
                                                        'compare.labels.editNamed',
                                                        { name: l.name },
                                                    )}
                                                    onClick={() =>
                                                        setOpen(`edit:${l.id}`)
                                                    }
                                                >
                                                    <PencilLine />
                                                </Button>
                                                {labels.length > 1 && (
                                                    <Button
                                                        size="icon-sm"
                                                        variant="ghost"
                                                        disabled={busy}
                                                        aria-label={t(
                                                            'compare.labels.mergeNamed',
                                                            { name: l.name },
                                                        )}
                                                        onClick={() =>
                                                            setOpen(
                                                                `merge:${l.id}`,
                                                            )
                                                        }
                                                    >
                                                        <Merge />
                                                    </Button>
                                                )}
                                                <Button
                                                    size="icon-sm"
                                                    variant="ghost"
                                                    disabled={busy}
                                                    aria-label={t(
                                                        'compare.labels.deleteNamed',
                                                        { name: l.name },
                                                    )}
                                                    onClick={() =>
                                                        void remove(l)
                                                    }
                                                >
                                                    <Trash2 />
                                                </Button>
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            )}
            {open === 'new' ? (
                <LabelForm labels={labels} onDone={() => setOpen('')} />
            ) : (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setOpen('new')}
                >
                    <Plus /> {t('compare.labels.new')}
                </Button>
            )}
        </div>
    );
}

function MergeForm({
    label,
    labels,
    onDone,
}: {
    label: CampaignLabel;
    labels: CampaignLabel[];
    onDone: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const id = useId();
    const [into, setInto] = useState('');
    const [busy, start] = useTransition();
    return (
        <div className="space-y-3 rounded-lg border p-3">
            <Label htmlFor={id}>{t('compare.labels.mergeInto')}</Label>
            <Select value={into} onValueChange={setInto}>
                <SelectTrigger id={id} className="w-full">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {byGroup(labels.filter((l) => l.id !== label.id)).flatMap(
                        (g) =>
                            g.labels.map((l) => (
                                <SelectItem key={l.id} value={l.id}>
                                    <TagDot color={l.color} /> {l.name}
                                </SelectItem>
                            )),
                    )}
                </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
                {t('compare.labels.mergeText', {
                    name: label.name,
                    count: label.campaigns,
                })}
            </p>
            <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={onDone}>
                    {t('common.cancel')}
                </Button>
                <Button
                    size="sm"
                    disabled={!into || busy}
                    onClick={() =>
                        start(async () => {
                            if (!notify(await mergeLabelAction(label.id, into)))
                                return;
                            router.refresh();
                            onDone();
                        })
                    }
                >
                    {busy && <Spinner />} {t('compare.labels.merge')}
                </Button>
            </div>
        </div>
    );
}

function LabelForm({
    label,
    labels,
    onDone,
}: {
    label?: CampaignLabel;
    labels: CampaignLabel[];
    onDone: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const id = useId();
    const [name, setName] = useState(label?.name ?? '');
    const [group, setGroup] = useState(label?.group ?? '');
    const [color, setColor] = useState(
        label && label.color in TAG_COLORS
            ? label.color
            : NEXT_COLORS[labels.length % NEXT_COLORS.length]!,
    );
    const [error, setError] = useState('');
    const [busy, start] = useTransition();
    const same = labels.find(
        (l) => l.id !== label?.id && fold(l.name) === fold(name.trim()),
    );
    const problem = same
        ? t('compare.labels.exists', { name: same.name })
        : error;
    const groups = [...new Set(labels.map((l) => l.group).filter(Boolean))];
    return (
        <form
            className="space-y-3 rounded-lg border p-3"
            data-testid="label-form"
            onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!name.trim() || same) return;
                start(async () => {
                    const r = await saveLabelAction(label?.id ?? null, {
                        name: name.trim(),
                        color,
                        group: group.trim(),
                    });
                    if (!r.ok) {
                        setError(
                            Object.values(r.fieldErrors ?? {})[0] ?? r.message,
                        );
                        return;
                    }
                    notify(r);
                    router.refresh();
                    onDone();
                });
            }}
        >
            <div className="space-y-1.5">
                <Label htmlFor={`${id}-name`}>{t('compare.labels.name')}</Label>
                <Input
                    id={`${id}-name`}
                    autoFocus
                    maxLength={60}
                    value={name}
                    aria-invalid={!!problem || undefined}
                    aria-describedby={problem ? `${id}-error` : undefined}
                    onChange={(e) => {
                        setName(e.target.value);
                        setError('');
                    }}
                />
                {problem && (
                    <p
                        id={`${id}-error`}
                        role="alert"
                        className="text-sm text-destructive"
                    >
                        {problem}
                    </p>
                )}
            </div>
            <Segmented
                aria-label={t('compare.labels.color')}
                value={color}
                onValueChange={setColor}
                options={Object.keys(TAG_COLORS).map((c) => ({
                    value: c,
                    label: (
                        <span className="sr-only">
                            {t(`contacts.tags.colors.${c}` as MessageKey)}
                        </span>
                    ),
                    title: t(`contacts.tags.colors.${c}` as MessageKey),
                    icon: <TagDot color={c} />,
                }))}
            />
            <div className="space-y-1.5">
                <Label htmlFor={`${id}-group`}>
                    {t('compare.labels.group')}
                </Label>
                <Input
                    id={`${id}-group`}
                    maxLength={40}
                    list={`${id}-groups`}
                    value={group}
                    aria-describedby={`${id}-hint`}
                    onChange={(e) => setGroup(e.target.value)}
                />
                <datalist id={`${id}-groups`}>
                    {groups.map((g) => (
                        <option key={g} value={g} />
                    ))}
                </datalist>
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                    {t('compare.labels.groupHint')}
                </p>
            </div>
            <div className="flex justify-end gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onDone}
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

export type LabelFilterValue = {
    ids: string[];
    match: 'any' | 'all' | 'none';
};

/** The list's label filter; the choice is kept in the address. */
export function LabelFilter({
    labels,
    value,
    onChange,
}: {
    labels: CampaignLabel[];
    value: LabelFilterValue;
    onChange: (v: LabelFilterValue) => void;
}) {
    const t = useT();
    const chosen = labels.filter((l) => value.ids.includes(l.id));
    const on = value.match === 'none' || chosen.length > 0;
    return (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Popover>
                <PopoverTrigger asChild>
                    <Button
                        size="sm"
                        variant={on ? 'secondary' : 'outline'}
                        data-testid="label-filter"
                    >
                        <Tags /> {t('compare.x.labels')}
                    </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="space-y-3">
                    <Segmented
                        fill
                        aria-label={t('compare.labels.match')}
                        value={value.match === 'none' ? undefined : value.match}
                        disabled={value.match === 'none'}
                        onValueChange={(match) => onChange({ ...value, match })}
                        options={(['any', 'all'] as const).map((v) => ({
                            value: v,
                            label: t(`compare.labels.${v}`),
                        }))}
                    />
                    {value.match !== 'none' && (
                        <LabelPicker
                            labels={labels}
                            value={value.ids}
                            onChange={(ids) => onChange({ ...value, ids })}
                            canCreate={false}
                        />
                    )}
                    <label className="flex cursor-pointer items-center gap-2 border-t pt-3 text-sm">
                        <Checkbox
                            checked={value.match === 'none'}
                            onCheckedChange={(v) =>
                                onChange({
                                    ids: [],
                                    match: v ? 'none' : 'any',
                                })
                            }
                        />
                        {t('compare.labels.unlabelled')}
                    </label>
                </PopoverContent>
            </Popover>
            {value.match === 'none' && (
                <span className="text-sm">
                    {t('compare.labels.unlabelled')}
                </span>
            )}
            <LabelChips labels={chosen} />
            {chosen.length > 1 && value.match === 'all' && (
                <span className="text-xs text-muted-foreground">
                    ({t('compare.labels.all')})
                </span>
            )}
            {on && (
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onChange({ ids: [], match: 'any' })}
                >
                    {t('compare.labels.clear')}
                </Button>
            )}
        </div>
    );
}
