'use client';

import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
    Popover,
    PopoverAnchor,
    PopoverContent,
} from '@/components/ui/popover';
import { useT } from '@/i18n/client';
import { fold } from '@/i18n/text';
import { cn } from '@/lib/utils';
import { TagChip } from './tag-chip';

type TagOption = { name: string; color: string };

/** Characters in a tag's name. */
const MAX_LENGTH = 60;

/**
 * Tag list with the existing tags offered while typing. Enter takes the
 * marked one, or creates the typed tag when it is marked; a comma adds what
 * is typed; Backspace in an empty box removes the last one. New names
 * become new tags when the form is saved (or, with `existingOnly`, are kept
 * as typed and pointed out: a rule on them matches nobody).
 */
export function TagsInput({
    id,
    value,
    onChange,
    suggestions,
    max = 50,
    disabled,
    invalid,
    describedBy,
    existingOnly = false,
    'aria-label': ariaLabel,
}: {
    id?: string;
    value: string[];
    onChange: (tags: string[]) => void;
    suggestions: TagOption[];
    max?: number;
    disabled?: boolean;
    invalid?: boolean;
    describedBy?: string;
    existingOnly?: boolean;
    'aria-label'?: string;
}) {
    const t = useT();
    const listId = useId();
    const [text, setText] = useState('');
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const known = (name: string) =>
        suggestions.find((s) => fold(s.name) === fold(name));
    const has = (name: string) => value.some((v) => fold(v) === fold(name));
    const add = (raw: string) => {
        const name = raw.trim();
        if (name.length > MAX_LENGTH) {
            setText(raw);
            return;
        }
        setText('');
        setActive(0);
        if (!name || has(name) || value.length >= max) return;
        // The existing tag's spelling, when only case or accents differ.
        onChange([...value, known(name)?.name ?? name]);
    };

    const typed = text.trim();
    const tooLong = typed.length > MAX_LENGTH;
    const needle = fold(typed);
    const rank = (s: string) =>
        s === needle ? 0 : s.startsWith(needle) ? 1 : 2;
    const matches = suggestions
        .filter((s) => !has(s.name) && fold(s.name).includes(needle))
        .sort((a, b) => rank(fold(a.name)) - rank(fold(b.name)))
        .slice(0, 8);
    const options: { name: string; color?: string }[] = [...matches];
    if (typed && !tooLong && !existingOnly && !known(typed) && !has(typed))
        options.push({ name: typed });
    const shown = open && options.length > 0 && value.length < max;
    const unknown = existingOnly ? value.filter((v) => !known(v)) : [];

    return (
        <div className="space-y-2">
            {value.length > 0 && (
                <ul
                    className="flex flex-wrap gap-1"
                    aria-label={t('contacts.tagsInput.chosen')}
                >
                    {value.map((tag) => (
                        <li key={tag}>
                            <TagChip
                                name={tag}
                                color={known(tag)?.color ?? 'gray'}
                            >
                                {!disabled && (
                                    <button
                                        type="button"
                                        className="-mr-1 rounded-full outline-none hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                                        aria-label={t(
                                            'contacts.tagsInput.remove',
                                            { name: tag },
                                        )}
                                        onClick={() =>
                                            onChange(
                                                value.filter((v) => v !== tag),
                                            )
                                        }
                                    >
                                        <X className="size-3" />
                                    </button>
                                )}
                            </TagChip>
                        </li>
                    ))}
                </ul>
            )}
            {!disabled && value.length < max && (
                <Popover open={shown} onOpenChange={setOpen}>
                    <PopoverAnchor asChild>
                        <Input
                            id={id}
                            role="combobox"
                            autoComplete="off"
                            aria-label={ariaLabel}
                            aria-expanded={shown}
                            aria-controls={shown ? listId : undefined}
                            aria-autocomplete="list"
                            aria-activedescendant={
                                shown ? `${listId}-${active}` : undefined
                            }
                            value={text}
                            placeholder={t('contacts.tagsInput.placeholder')}
                            aria-invalid={invalid || tooLong || undefined}
                            aria-describedby={describedBy}
                            onFocus={() => setOpen(true)}
                            onClick={() => setOpen(true)}
                            onChange={(e) => {
                                const v = e.target.value;
                                setOpen(true);
                                setActive(0);
                                if (v.endsWith(',')) add(v.slice(0, -1));
                                else setText(v);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    // Without a text nothing was chosen.
                                    if (shown && (typed || active > 0))
                                        add(options[active]!.name);
                                    else add(text);
                                } else if (e.key === 'ArrowDown' && shown) {
                                    e.preventDefault();
                                    setActive((a) =>
                                        Math.min(options.length - 1, a + 1),
                                    );
                                } else if (e.key === 'ArrowUp' && shown) {
                                    e.preventDefault();
                                    setActive((a) => Math.max(0, a - 1));
                                } else if (
                                    e.key === 'Backspace' &&
                                    text === '' &&
                                    value.length > 0
                                ) {
                                    onChange(value.slice(0, -1));
                                }
                            }}
                            onBlur={() => {
                                setOpen(false);
                                if (typed) add(text);
                            }}
                        />
                    </PopoverAnchor>
                    <PopoverContent
                        id={listId}
                        role="listbox"
                        aria-label={t('contacts.fields.tags')}
                        className="max-h-60 w-(--radix-popover-trigger-width) min-w-48 overflow-y-auto p-1"
                        onOpenAutoFocus={(e) => e.preventDefault()}
                        onCloseAutoFocus={(e) => e.preventDefault()}
                    >
                        {options.map((o, i) => (
                            <div
                                key={o.name}
                                id={`${listId}-${i}`}
                                role="option"
                                aria-selected={i === active}
                                // The field keeps the focus.
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() => setActive(i)}
                                onClick={() => add(o.name)}
                                className={cn(
                                    'cursor-pointer rounded-md px-2 py-1.5 text-sm',
                                    i === active && 'bg-accent',
                                )}
                            >
                                {o.color ? (
                                    <TagChip name={o.name} color={o.color} />
                                ) : (
                                    t('contacts.bulk.createTag', {
                                        name: o.name,
                                    })
                                )}
                            </div>
                        ))}
                    </PopoverContent>
                </Popover>
            )}
            {max > 1 && value.length >= max && (
                <p className="text-xs text-muted-foreground">
                    {t('contacts.tagsInput.max', { max })}
                </p>
            )}
            {tooLong && (
                <p role="alert" className="text-sm text-destructive">
                    {t('contacts.segments.problems.tooLong', {
                        max: MAX_LENGTH,
                    })}
                </p>
            )}
            {unknown.length > 0 && (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                    {t('contacts.tagsInput.unknown', {
                        count: unknown.length,
                        names: unknown.join(', '),
                    })}
                </p>
            )}
        </div>
    );
}
