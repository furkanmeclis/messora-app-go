'use client';

import {
    useDeferredValue,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type ReactNode,
} from 'react';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import { Highlight } from '@/components/highlight';
import { TagDot, TagChip } from '@/app/(panel)/contacts/tag-chip';
import {
    TemplateSortSelect,
    useTemplateSort,
} from '@/components/template-sort';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { WhatsAppPreview } from '@/components/whatsapp-preview';
import { useLocale, useT } from '@/i18n/client';
import type { Translate } from '@/i18n/translate';
import { libraryPreviewSrc } from '@/lib/media-url';
import { templateLanguageName } from '@/lib/template-languages';
import { findRanges, matchTemplate, searchWords } from '@/lib/template-search';
import { sortTemplates } from '@/lib/template-sort';
import {
    isMediaHeader,
    parseComponents,
    shapeOf,
    templateKey,
} from '@/lib/templates';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

/** What the picker needs to know about a template. */
export type PickableTemplate = Pick<
    Schemas['Template'],
    | 'name'
    | 'language'
    | 'category'
    | 'parameter_format'
    | 'components'
    | 'tags'
    | 'files'
    | 'newest_at'
    | 'last_used_at'
>;

const ALL = 'all';
const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'] as const;

function categoryLabel(t: Translate, value: string): string {
    const c = CATEGORIES.find((x) => x === value.toUpperCase());
    return c ? t(`templates.categories.${c}`) : value.toLowerCase();
}

const mediaOf = (x: PickableTemplate) => {
    const shape = shapeOf(x as Schemas['Template']);
    const file = shape.file;
    if (!file || file.kind === 'document') return shape.exampleMedia;
    return file.kind === 'image'
        ? libraryPreviewSrc(file.asset_id)
        : `/bff/library/${file.asset_id}`;
};

/**
 * Chooses one template: a list with search, order and filters, and the
 * whole message beside it. The arrow keys move, Enter takes, Escape closes;
 * all of it from the search field, so an agent never leaves the keyboard.
 */
export function TemplatePicker({
    templates,
    value,
    onChange,
    placeholder,
    titleOf = (x) => x.name,
    unknown,
    id,
    className,
    disabled,
    shortcut,
    'aria-label': ariaLabel,
}: {
    templates: PickableTemplate[];
    /** templateKey of the chosen one, '' for none. */
    value: string;
    onChange: (key: string) => void;
    placeholder: string;
    /** What people call it, when that is not its name. */
    titleOf?: (x: PickableTemplate) => string;
    /** What the button says for a value that is not in the list. */
    unknown?: string;
    id?: string;
    className?: string;
    disabled?: boolean;
    /** A single key that goes to the field (see components/shortcuts). */
    shortcut?: string;
    'aria-label'?: string;
}) {
    const [open, setOpen] = useState(false);
    const dialogId = useId();
    const chosen = templates.find((x) => templateKey(x) === value);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button
                    type="button"
                    id={id}
                    disabled={disabled}
                    // A field with a value, like the other choosers; its list
                    // opens in a dialog of its own.
                    role="combobox"
                    aria-expanded={open}
                    aria-controls={dialogId}
                    aria-label={ariaLabel}
                    data-testid="template-picker"
                    data-value={value}
                    data-shortcut={shortcut}
                    data-shortcut-focus={shortcut && ''}
                    className={cn(
                        'flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-sm transition-colors outline-none hover:bg-accent/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30',
                        className,
                    )}
                >
                    <span
                        className={cn(
                            'truncate',
                            !value && 'text-muted-foreground',
                        )}
                    >
                        {chosen
                            ? `${titleOf(chosen)} (${chosen.language})`
                            : value
                              ? (unknown ?? value)
                              : placeholder}
                    </span>
                    <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
                </button>
            </DialogTrigger>
            <DialogContent
                id={dialogId}
                className="flex h-[min(44rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl"
                data-testid="template-picker-dialog"
            >
                <PickerBody
                    templates={templates}
                    value={value}
                    titleOf={titleOf}
                    onPick={(key) => {
                        setOpen(false);
                        onChange(key);
                    }}
                />
            </DialogContent>
        </Dialog>
    );
}

function PickerBody({
    templates,
    value,
    titleOf,
    onPick,
}: {
    templates: PickableTemplate[];
    value: string;
    titleOf: (x: PickableTemplate) => string;
    onPick: (key: string) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const formatDate = useFormatDate();
    const [sort, setSort] = useTemplateSort();
    const [q, setQ] = useState('');
    const [category, setCategory] = useState<string>(ALL);
    const [language, setLanguage] = useState(ALL);
    const [tag, setTag] = useState(ALL);
    /** The marked row; null follows the list (the chosen one, else the first). */
    const [marked, setMarked] = useState<string | null>(null);
    const listId = useId();
    const listRef = useRef<HTMLDivElement>(null);
    const text = useDeferredValue(q);
    const words = useMemo(() => searchWords(text), [text]);

    const categories = CATEGORIES.filter((c) =>
        templates.some((x) => x.category.toUpperCase() === c),
    );
    const languages = [...new Set(templates.map((x) => x.language))].sort();
    const tags = useMemo(() => {
        const all = new Map(
            templates.flatMap((x) => x.tags ?? []).map((x) => [x.id, x]),
        );
        return [...all.values()].sort((a, b) =>
            a.name.localeCompare(b.name, locale),
        );
    }, [templates, locale]);

    const shown = useMemo(
        () =>
            sortTemplates(templates, sort).filter(
                (x) =>
                    (category === ALL ||
                        x.category.toUpperCase() === category) &&
                    (language === ALL || x.language === language) &&
                    (tag === ALL || x.tags?.some((y) => y.id === tag)) &&
                    (matchTemplate(x, words) !== null ||
                        words.every(
                            (w) => findRanges(titleOf(x), [w]).length > 0,
                        )),
            ),
        [templates, sort, category, language, tag, words, titleOf],
    );
    const key = marked ?? value;
    const active = shown.find((x) => templateKey(x) === key) ?? shown[0];
    const activeKey = active ? templateKey(active) : '';

    useEffect(() => {
        listRef.current
            ?.querySelector('[aria-selected="true"]')
            ?.scrollIntoView({ block: 'nearest' });
    }, [activeKey]);

    const move = (e: KeyboardEvent) => {
        if (e.nativeEvent.isComposing) return;
        const i = active ? shown.indexOf(active) : -1;
        const to = {
            ArrowDown: i + 1,
            ArrowUp: i - 1,
            PageDown: i + 8,
            PageUp: i - 8,
        }[e.key];
        if (to !== undefined) {
            e.preventDefault();
            const next = shown[Math.min(Math.max(to, 0), shown.length - 1)];
            if (next) setMarked(templateKey(next));
        } else if (e.key === 'Enter' && active) {
            e.preventDefault();
            onPick(activeKey);
        }
    };
    const filtered = category !== ALL || language !== ALL || tag !== ALL;
    const clear = () => {
        setQ('');
        setCategory(ALL);
        setLanguage(ALL);
        setTag(ALL);
    };

    return (
        <>
            <div className="space-y-2 border-b p-3 sm:p-4">
                <DialogTitle className="pr-8">
                    {t('templates.picker.title')}
                </DialogTitle>
                <DialogDescription className="sr-only">
                    {t('templates.picker.description')}
                </DialogDescription>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-64 sm:flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            autoFocus
                            role="combobox"
                            aria-expanded
                            aria-controls={listId}
                            aria-activedescendant={
                                active ? `${listId}-${activeKey}` : undefined
                            }
                            aria-label={t('templates.list.search')}
                            placeholder={t('templates.list.search')}
                            className="pl-8"
                            value={q}
                            onChange={(e) => {
                                setQ(e.target.value);
                                setMarked(null);
                            }}
                            onKeyDown={move}
                        />
                    </div>
                    <TemplateSortSelect value={sort} onChange={setSort} />
                    {categories.length > 1 && (
                        <Filter
                            label={t('templates.list.category')}
                            all={t('templates.list.allCategories')}
                            value={category}
                            onChange={setCategory}
                            options={categories.map((c) => [
                                c,
                                categoryLabel(t, c),
                            ])}
                        />
                    )}
                    {languages.length > 1 && (
                        <Filter
                            label={t('templates.list.language')}
                            all={t('templates.list.allLanguages')}
                            value={language}
                            onChange={setLanguage}
                            options={languages.map((l) => [
                                l,
                                templateLanguageName(l, locale),
                            ])}
                        />
                    )}
                    {tags.length > 0 && (
                        <Filter
                            label={t('templates.tags.filter')}
                            all={t('templates.tags.all')}
                            value={tag}
                            onChange={setTag}
                            options={tags.map((x) => [
                                x.id,
                                <span
                                    key={x.id}
                                    className="flex items-center gap-2"
                                >
                                    <TagDot color={x.color} />
                                    {x.name}
                                </span>,
                            ])}
                        />
                    )}
                </div>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_22rem]">
                <div className="flex min-h-0 flex-col">
                    <p
                        role="status"
                        className="px-4 pt-2 text-xs text-muted-foreground"
                    >
                        {t('templates.list.count', { count: shown.length })}
                    </p>
                    <div
                        ref={listRef}
                        id={listId}
                        role="listbox"
                        aria-label={t('templates.list.label')}
                        className="min-h-0 flex-1 overflow-y-auto p-2"
                    >
                        {shown.map((x) => (
                            <Row
                                key={templateKey(x)}
                                id={`${listId}-${templateKey(x)}`}
                                template={x}
                                title={titleOf(x)}
                                words={words}
                                active={x === active}
                                chosen={templateKey(x) === value}
                                note={
                                    sort !== 'used'
                                        ? undefined
                                        : x.last_used_at
                                          ? t('templates.picker.lastUsed', {
                                                date: formatDate(
                                                    x.last_used_at,
                                                ),
                                            })
                                          : t('templates.picker.neverUsed')
                                }
                                onPoint={() => setMarked(templateKey(x))}
                                onPick={() => onPick(templateKey(x))}
                            />
                        ))}
                        {shown.length === 0 && (
                            <div className="flex flex-col items-center gap-3 px-4 py-12 text-center text-sm text-muted-foreground">
                                {t('campaigns.wizard.noTemplateMatch')}
                                {(q || filtered) && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={clear}
                                    >
                                        <X /> {t('templates.filters.clear')}
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <aside className="hidden min-h-0 flex-col border-l bg-muted/20 md:flex">
                    {active && (
                        <>
                            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                                <h3 className="font-mono text-sm font-medium break-all">
                                    {titleOf(active)}
                                </h3>
                                <WhatsAppPreview
                                    components={active.components}
                                    category={active.category}
                                    mediaSrc={mediaOf(active)}
                                    words={words}
                                />
                            </div>
                            <div className="border-t p-3">
                                <Button
                                    className="w-full"
                                    onClick={() => onPick(activeKey)}
                                    data-testid="template-picker-use"
                                >
                                    <Check /> {t('templates.picker.use')}
                                </Button>
                            </div>
                        </>
                    )}
                </aside>
            </div>
        </>
    );
}

function Row({
    id,
    template: x,
    title,
    words,
    active,
    chosen,
    note,
    onPoint,
    onPick,
}: {
    id: string;
    template: PickableTemplate;
    title: string;
    words: string[];
    active: boolean;
    chosen: boolean;
    note?: string;
    onPoint: () => void;
    onPick: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const shape = shapeOf(x as Schemas['Template']);
    const parts = parseComponents(x.components);
    return (
        <div
            id={id}
            role="option"
            aria-selected={active}
            data-chosen={chosen || undefined}
            // The pointer marks a row only when it moves: the list scrolling
            // under it does not.
            onPointerMove={(e) => {
                if (e.pointerType === 'mouse' && !active) onPoint();
            }}
            onClick={onPick}
            className={cn(
                'cursor-pointer space-y-1 rounded-lg border border-transparent px-3 py-2 [contain-intrinsic-size:auto_5rem] [content-visibility:auto]',
                active && 'border-primary/40 bg-accent',
            )}
        >
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-sm font-medium">
                    <Highlight text={title} words={words} />
                </span>
                {chosen && (
                    <Check
                        className="size-4 shrink-0 text-primary"
                        aria-label={t('templates.picker.chosen')}
                    />
                )}
                <span className="shrink-0 text-xs text-muted-foreground">
                    {templateLanguageName(x.language, locale)}
                </span>
            </div>
            <p className="line-clamp-2 text-sm text-muted-foreground">
                <Highlight
                    text={[parts.header, parts.body]
                        .filter(Boolean)
                        .join(' · ')}
                    words={words}
                />
            </p>
            <div className="flex flex-wrap items-center gap-1">
                <Badge variant="outline">{categoryLabel(t, x.category)}</Badge>
                {isMediaHeader(shape.header) && (
                    <Badge variant="secondary">
                        {t(`params.media.${shape.header}`)}
                    </Badge>
                )}
                {(x.tags ?? []).map((y) => (
                    <TagChip key={y.id} name={y.name} color={y.color} />
                ))}
                {note && (
                    <span className="ml-auto text-xs text-muted-foreground">
                        {note}
                    </span>
                )}
            </div>
        </div>
    );
}

function Filter({
    label,
    all,
    value,
    onChange,
    options,
}: {
    label: string;
    all: string;
    value: string;
    onChange: (v: string) => void;
    options: [string, ReactNode][];
}) {
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger className="w-auto min-w-32" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={ALL}>{all}</SelectItem>
                {options.map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                        {l}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
