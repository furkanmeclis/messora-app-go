'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
    EmojiPicker as Frimousse,
    type EmojiData,
    type EmojiPickerListCategoryHeaderProps,
    type EmojiPickerListEmojiProps,
    type EmojiPickerListRowProps,
} from 'frimousse';
import {
    Apple,
    Clock,
    Flag,
    Heart,
    Lightbulb,
    PawPrint,
    Plane,
    Search,
    Smile,
    Trophy,
    Users,
    type LucideIcon,
} from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useT } from '@/i18n/client';
import type { Translate } from '@/i18n/translate';
import { toPickerData, type RawEmoji, type RawGroup } from '@/lib/emoji-data';
import {
    readRecent,
    readSkinTone,
    RECENT_MAX,
    rememberEmoji,
    saveSkinTone,
    SKIN_TONES,
    type SkinTone,
} from '@/lib/emoji-recent';
import { cn } from '@/lib/utils';

export type EmojiPickerProps = {
    /** Called with the chosen emoji (with the chosen skin tone). */
    onSelect: (emoji: string) => void;
    /** Focus the search field when the picker opens (default true). */
    autoFocus?: boolean;
    className?: string;
};

/** The grid's columns, as many as the recent row holds. */
const COLUMNS = RECENT_MAX;

/** Category tabs, by Emojibase group key. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
    'smileys-emotion': Smile,
    'people-body': Users,
    'animals-nature': PawPrint,
    'food-drink': Apple,
    'travel-places': Plane,
    activities: Trophy,
    objects: Lightbulb,
    symbols: Heart,
    flags: Flag,
};
const CATEGORY_KEYS = Object.keys(CATEGORY_ICONS);
const TONE_HAND: Record<SkinTone, string> = {
    none: '✋',
    light: '✋🏻',
    'medium-light': '✋🏼',
    medium: '✋🏽',
    'medium-dark': '✋🏾',
    dark: '✋🏿',
};

/** The bundled dataset, loaded with the picker's first use. */
const raw = () =>
    Promise.all([
        import('emojibase-data/en/data.json'),
        import('emojibase-data/en/messages.json'),
    ]);
const cache = new Map<string, Promise<EmojiData>>();

function dataFor(locale: string, t: Translate): Promise<EmojiData> {
    let p = cache.get(locale);
    if (!p) {
        p = raw().then(([data, messages]) => {
            const m = messages.default as unknown as {
                groups: RawGroup[];
                subgroups: { key: string; order: number }[];
            };
            const flagSubgroups = m.subgroups
                .filter(
                    (s) =>
                        s.key === 'country-flag' ||
                        s.key === 'subdivision-flag',
                )
                .map((s) => s.order);
            const labels = Object.fromEntries(
                CATEGORY_KEYS.map((k) => [
                    k,
                    t(`emoji.categories.${k}` as Parameters<Translate>[0]),
                ]),
            );
            const tones = Object.fromEntries(
                SKIN_TONES.filter((s) => s !== 'none').map((s) => [
                    s,
                    t(`emoji.skinTones.${s}`),
                ]),
            ) as EmojiData['skinTones'];
            return toPickerData(
                data.default as unknown as RawEmoji[],
                m.groups,
                flagSubgroups,
                labels,
                tones,
                locale,
            ) as EmojiData;
        });
        p.catch(() => cache.delete(locale));
        cache.set(locale, p);
    }
    return p;
}

function CategoryHeader({
    category,
    ...props
}: EmojiPickerListCategoryHeaderProps) {
    return (
        <div
            {...props}
            className="bg-popover px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground"
        >
            {category.label}
        </div>
    );
}

function Row({ children, ...props }: EmojiPickerListRowProps) {
    return (
        <div {...props} className="scroll-my-1 px-1">
            {children}
        </div>
    );
}

function Emoji({ emoji, ...props }: EmojiPickerListEmojiProps) {
    return (
        <button
            {...props}
            className="flex size-9 items-center justify-center rounded-md text-xl data-[active]:bg-accent"
            data-testid="emoji-option"
        >
            {emoji.emoji}
        </button>
    );
}

/**
 * The full emoji picker: categories with tabs, search (English and
 * Turkish words), recently used emojis and skin tones, keyboard navigable
 * (arrows and Enter from the search field). Use it through the lazy
 * `EmojiPicker` of ./index.
 */
export default function EmojiPicker({
    onSelect,
    autoFocus = true,
    className,
}: EmojiPickerProps) {
    const t = useT();
    const locale = useLocale();
    const [search, setSearch] = useState('');
    // Client only (the picker is not rendered on the server).
    const [recent, setRecent] = useState<string[]>(() => readRecent());
    const [tone, setTone] = useState<SkinTone>(() => readSkinTone());
    const [active, setActive] = useState(0);
    const viewport = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (autoFocus) searchRef.current?.focus({ preventScroll: true });
    }, [autoFocus]);

    const resolve = useCallback(
        (loc: string) => dataFor(loc, t),
        // t follows the locale, which reloads the data anyway.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [],
    );

    const choose = (emoji: string) => {
        setRecent(rememberEmoji(emoji));
        onSelect(emoji);
    };

    // The category whose header is at the top of the list.
    const onScroll = () => {
        const el = viewport.current;
        if (!el) return;
        const cats = el.querySelectorAll<HTMLElement>('[frimousse-category]');
        let i = 0;
        cats.forEach((c, n) => {
            if (c.offsetTop <= el.scrollTop + 4) i = n;
        });
        setActive(i);
    };
    const jump = (i: number) => {
        const go = () => {
            const el = viewport.current;
            const c = el?.querySelectorAll<HTMLElement>('[frimousse-category]')[
                i
            ];
            if (el && c) el.scrollTo({ top: c.offsetTop });
            setActive(i);
        };
        if (!search) return go();
        // The picker rebuilds the full list when idle after the search is
        // cleared; scroll once it has.
        setSearch('');
        setTimeout(go, 150);
    };

    const shownRecent = search ? [] : recent;

    return (
        <Frimousse.Root
            className={cn(
                'isolate flex h-[23rem] w-[21.5rem] max-w-[calc(100vw-2rem)] flex-col bg-popover text-popover-foreground',
                className,
            )}
            locale={locale}
            columns={COLUMNS}
            skinTone={tone}
            resolveEmojiData={resolve}
            onEmojiSelect={(e) => choose(e.emoji)}
            aria-label={t('emoji.picker')}
            data-testid="emoji-picker"
        >
            <div className="flex items-center gap-1.5 p-2 pb-1">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Frimousse.Search
                        ref={searchRef}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('emoji.search')}
                        aria-label={t('emoji.search')}
                        className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent py-1 pr-2.5 pl-8 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30 [&::-webkit-search-cancel-button]:hidden"
                    />
                </div>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 text-lg"
                            aria-label={`${t('emoji.skinTone')}: ${t(`emoji.skinTones.${tone}`)}`}
                            title={t('emoji.skinTone')}
                            data-testid="emoji-skin-tone"
                        >
                            {TONE_HAND[tone]}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-40">
                        <DropdownMenuLabel>
                            {t('emoji.skinTone')}
                        </DropdownMenuLabel>
                        <DropdownMenuRadioGroup
                            value={tone}
                            onValueChange={(v) => {
                                const next = v as SkinTone;
                                setTone(next);
                                saveSkinTone(next);
                            }}
                        >
                            {SKIN_TONES.map((s) => (
                                <DropdownMenuRadioItem key={s} value={s}>
                                    <span className="text-base">
                                        {TONE_HAND[s]}
                                    </span>
                                    {t(`emoji.skinTones.${s}`)}
                                </DropdownMenuRadioItem>
                            ))}
                        </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            <div
                role="tablist"
                aria-label={t('emoji.picker')}
                className="flex items-center justify-between border-b px-1.5 pb-1"
            >
                {CATEGORY_KEYS.map((k, i) => {
                    const Icon = CATEGORY_ICONS[k]!;
                    const label = t(
                        `emoji.categories.${k}` as Parameters<Translate>[0],
                    );
                    const on = !search && active === i;
                    return (
                        <button
                            key={k}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            aria-label={label}
                            title={label}
                            onClick={() => jump(i)}
                            className={cn(
                                'flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                on && 'bg-accent text-accent-foreground',
                            )}
                        >
                            <Icon className="size-4" />
                        </button>
                    );
                })}
            </div>
            {shownRecent.length > 0 && (
                <section
                    aria-label={t('emoji.recent')}
                    className="border-b px-1 pb-1"
                    data-testid="emoji-recent"
                >
                    <p className="flex items-center gap-1 px-1 pt-2 pb-1 text-xs font-medium text-muted-foreground">
                        <Clock className="size-3" /> {t('emoji.recent')}
                    </p>
                    <div className="flex">
                        {shownRecent.map((e) => (
                            <button
                                key={e}
                                type="button"
                                aria-label={e}
                                onClick={() => choose(e)}
                                className="flex size-9 items-center justify-center rounded-md text-xl hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                style={{
                                    fontFamily: 'var(--frimousse-emoji-font)',
                                }}
                            >
                                {e}
                            </button>
                        ))}
                    </div>
                </section>
            )}
            <Frimousse.Viewport
                ref={viewport}
                onScroll={onScroll}
                className="relative flex-1 outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
                <Frimousse.Loading className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Spinner /> {t('emoji.loading')}
                </Frimousse.Loading>
                <Frimousse.Empty className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-muted-foreground">
                    {({ search: s }) => t('emoji.empty', { search: s })}
                </Frimousse.Empty>
                <Frimousse.List
                    className="pb-1 select-none"
                    components={{ CategoryHeader, Row, Emoji }}
                />
            </Frimousse.Viewport>
            <Frimousse.ActiveEmoji>
                {({ emoji }) => (
                    <div
                        className="flex h-9 items-center gap-2 border-t px-3 text-xs text-muted-foreground"
                        aria-hidden
                    >
                        {emoji ? (
                            <>
                                <span className="text-lg">{emoji.emoji}</span>
                                <span className="truncate">{emoji.label}</span>
                            </>
                        ) : (
                            <span className="truncate">
                                {t('emoji.picker')}
                            </span>
                        )}
                    </div>
                )}
            </Frimousse.ActiveEmoji>
        </Frimousse.Root>
    );
}
