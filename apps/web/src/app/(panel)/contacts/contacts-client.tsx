'use client';

import { useOpenFromQuery } from '@/hooks/use-open-from-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import {
    AlertCircle,
    ChevronDown,
    Download,
    ListFilter,
    Search,
    UserPlus,
    X,
} from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { FormStatus, TextField, fieldError } from '@/components/forms';
import { newIdempotencyKey } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useNumbers, useT } from '@/i18n/client';
import { CONSENT_STATUSES } from '@/lib/consent';
import {
    activeContactFilters,
    contactParams,
    type ContactFilterKey,
    type ContactFilterState,
} from '@/lib/contact-filters';
import {
    createContactAction,
    type ContactResult,
    type NumberOwner,
} from './actions';
import { FormButtons } from './form-buttons';
import { useSubmit } from './use-submit';

type Option = { id: string; name: string };
const ANY = 'any';

// ── Filters ────────────────────────────────────────────────────────────────

/**
 * The list's search and one panel with every other filter, as in the inbox.
 * What is on shows as chips that can be taken off.
 */
export function ContactFilters({
    filters,
    tags,
    groups,
    segments,
}: {
    filters: ContactFilterState;
    tags: Option[];
    groups: Option[];
    segments: Option[];
}) {
    const t = useT();
    const router = useRouter();
    const params = useSearchParams();
    const [q, setQ] = useState(filters.q);
    const input = useRef<HTMLInputElement>(null);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);

    // The search changed elsewhere (filters cleared, back): show it, but
    // never replace what is being typed.
    useEffect(() => {
        if (document.activeElement !== input.current) {
            clearTimeout(timer.current);
            setQ(filters.q);
        }
    }, [filters.q]);

    // Sort and page size stay; what is typed goes along with every change.
    const href = (patch: Partial<ContactFilterState>) => {
        const sp = contactParams({ ...filters, q: q.trim(), ...patch });
        for (const k of ['sort', 'limit']) {
            const v = params.get(k);
            if (v) sp.set(k, v);
        }
        return sp.size ? `/contacts?${sp}` : '/contacts';
    };
    const go = (patch: Partial<ContactFilterState>) => {
        clearTimeout(timer.current);
        router.replace(href(patch), { scroll: false });
    };

    const statuses = CONSENT_STATUSES.map((s) => ({
        id: s as string,
        name: t(`consent.statuses.${s}`),
    }));
    const fields: Record<
        ContactFilterKey,
        { label: string; options: Option[] }
    > = {
        tag_id: { label: t('contacts.filters.tag'), options: tags },
        group_id: { label: t('contacts.filters.group'), options: groups },
        segment_id: { label: t('contacts.filters.segment'), options: segments },
        marketing_consent: {
            label: t('consent.filters.marketing'),
            options: statuses,
        },
        service_consent: {
            label: t('consent.filters.service'),
            options: statuses,
        },
        opted_out: {
            label: t('contacts.consent.label'),
            options: [
                { id: 'false', name: t('contacts.consent.subscribed') },
                { id: 'true', name: t('contacts.consent.optedOut') },
            ],
        },
        reachability: {
            label: t('consent.filters.reachability'),
            options: [
                {
                    id: 'meta_marketing_stopped',
                    name: t('consent.flags.metaStopped'),
                },
                {
                    id: 'undeliverable',
                    name: t('consent.flags.undeliverable'),
                },
            ],
        },
        ai_profile: {
            label: t('contacts.filters.origin'),
            options: [{ id: 'true', name: t('contacts.filters.aiProfile') }],
        },
        // Set by a link on an import's page only.
        import_id: { label: t('contacts.filters.import'), options: [] },
    };
    const on = activeContactFilters(filters);
    const chip = (k: ContactFilterKey) => {
        const { label, options } = fields[k];
        const name = options.find((o) => o.id === filters[k])?.name;
        return name ? `${label}: ${name}` : label;
    };
    return (
        <>
            <form
                role="search"
                className="relative min-w-0 flex-1 sm:max-w-xs"
                onSubmit={(e) => {
                    e.preventDefault();
                    go({});
                }}
            >
                <Label htmlFor="contact-search" className="sr-only">
                    {t('common.search')}
                </Label>
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    ref={input}
                    id="contact-search"
                    type="search"
                    className="pl-8"
                    data-search
                    placeholder={t('contacts.filters.searchPlaceholder')}
                    maxLength={100}
                    value={q}
                    onChange={(e) => {
                        const next = e.target.value;
                        setQ(next);
                        clearTimeout(timer.current);
                        timer.current = setTimeout(
                            () => go({ q: next.trim() }),
                            300,
                        );
                    }}
                />
            </form>
            <Popover>
                <PopoverTrigger asChild>
                    <Button variant="outline" data-testid="contact-filters">
                        <ListFilter /> {t('inbox.filters.button')}
                        {on.length > 0 && (
                            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
                                {on.length}
                            </span>
                        )}
                    </Button>
                </PopoverTrigger>
                <PopoverContent
                    align="end"
                    aria-label={t('inbox.filters.button')}
                    className="max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] space-y-3 overflow-y-auto"
                >
                    {(Object.keys(fields) as ContactFilterKey[])
                        .filter((k) => fields[k].options.length > 0)
                        .map((k) => (
                            <div key={k} className="space-y-1.5">
                                <div className="text-xs text-muted-foreground">
                                    {fields[k].label}
                                </div>
                                <Select
                                    value={filters[k] || ANY}
                                    onValueChange={(v) =>
                                        go({ [k]: v === ANY ? '' : v })
                                    }
                                >
                                    <SelectTrigger
                                        className="w-full"
                                        aria-label={fields[k].label}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value={ANY}>
                                            {t('contacts.filters.any')}
                                        </SelectItem>
                                        {fields[k].options.map((o) => (
                                            <SelectItem key={o.id} value={o.id}>
                                                {o.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        ))}
                </PopoverContent>
            </Popover>
            {on.length > 0 && (
                <div
                    className="flex basis-full flex-wrap items-center gap-1.5"
                    data-testid="active-filters"
                >
                    {on.map((k) => (
                        <Link
                            key={k}
                            replace
                            scroll={false}
                            href={href({ [k]: '' })}
                            aria-label={t('inbox.filters.remove', {
                                name: chip(k),
                            })}
                            data-testid={`active-filter-${k}`}
                            className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 py-1 pr-1.5 pl-2.5 text-xs font-medium text-primary outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <span className="truncate">{chip(k)}</span>
                            <X className="size-3 shrink-0" />
                        </Link>
                    ))}
                    {on.length > 1 && (
                        <Link
                            replace
                            scroll={false}
                            href={href(
                                Object.fromEntries(on.map((k) => [k, ''])),
                            )}
                            className="px-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                            {t('contacts.filters.clear')}
                        </Link>
                    )}
                </div>
            )}
        </>
    );
}

// ── Export ─────────────────────────────────────────────────────────────────

export function ExportMenu({
    query,
    total,
}: {
    query: string;
    /** How many contacts match the filters. */
    total: number;
}) {
    const t = useT();
    const { number } = useNumbers();
    const href = (format: 'csv' | 'xlsx') => {
        const sp = new URLSearchParams(query);
        sp.set('format', format);
        return `/bff/contacts/export?${sp}`;
    };
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" shortcut="e">
                    <Download /> {t('contacts.export')} <ChevronDown />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                    {t('contacts.exportCount', {
                        count: total,
                        formatted: number(total),
                    })}
                </DropdownMenuLabel>
                <DropdownMenuItem asChild>
                    <a href={href('csv')} download>
                        CSV (.csv)
                    </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <a href={href('xlsx')} download>
                        Excel (.xlsx)
                    </a>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

// ── New contact ────────────────────────────────────────────────────────────

export function NewContactDialog() {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    useOpenFromQuery(setOpen);
    const [key, setKey] = useState(newIdempotencyKey);
    const ask = useConfirm();
    const form = useRef<HTMLFormElement>(null);
    const [state, action, pending] = useActionState<
        ContactResult | null,
        FormData
    >(createContactAction, null);

    // A key belongs to one request body: the API rejects a changed body
    // under a used key, so a corrected submission gets a fresh one.
    const submit = useSubmit((form) => {
        let k = key;
        if (state && !state.ok) {
            k = newIdempotencyKey();
            setKey(k);
        }
        form.set('idempotency_key', k);
        action(form);
    });
    useEffect(() => {
        if (state?.ok) router.push(`/contacts/${state.data.id}`);
    }, [state, router]);

    return (
        <Dialog
            open={open}
            onOpenChange={async (o) => {
                const typed = [
                    ...(form.current?.querySelectorAll<HTMLInputElement>(
                        'input:not([type=hidden])',
                    ) ?? []),
                ].some((i) => i.value.trim() !== '');
                if (
                    !o &&
                    typed &&
                    !(await ask({
                        title: t('settingsNav.unsavedTitle'),
                        description: t('settingsNav.unsavedBody'),
                        confirmLabel: t('settingsNav.leave'),
                        destructive: true,
                    }))
                )
                    return;
                setOpen(o);
                if (!o) setKey(newIdempotencyKey());
            }}
        >
            <DialogTrigger asChild>
                <Button shortcut="n">
                    <UserPlus /> {t('contacts.create.title')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('contacts.create.title')}</DialogTitle>
                    <DialogDescription>
                        {t('contacts.create.description')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    ref={form}
                    onSubmit={submit}
                    noValidate
                    className="space-y-4"
                >
                    <input type="hidden" name="idempotency_key" value={key} />
                    {state && !state.ok && state.owner ? (
                        <NumberTaken owner={state.owner} />
                    ) : (
                        <FormStatus state={state?.ok ? null : state} />
                    )}
                    <FieldGroup>
                        <TextField
                            label={t('contacts.fields.phone')}
                            name="phone"
                            type="tel"
                            required
                            autoFocus
                            hint={t('contacts.create.phoneHint')}
                            maxLength={24}
                            error={fieldError(state, 'phone')}
                        />
                        <TextField
                            label={t('contacts.fields.name')}
                            name="name"
                            maxLength={200}
                            error={fieldError(state, 'name')}
                        />
                        <TextField
                            label={t('contacts.fields.email')}
                            name="email"
                            type="email"
                            maxLength={254}
                            error={fieldError(state, 'email')}
                        />
                    </FieldGroup>
                    <FormButtons pending={pending}>
                        {t('contacts.create.submit')}
                    </FormButtons>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** The number belongs to somebody: say who, and lead there. */
function NumberTaken({ owner }: { owner: NumberOwner }) {
    const t = useT();
    return (
        <Alert variant="destructive" data-testid="number-taken">
            <AlertCircle />
            <AlertDescription className="wrap-anywhere">
                <p>{t('contacts.create.exists', { name: owner.name })}</p>
                <Link
                    href={`/contacts/${owner.id}`}
                    className="font-medium underline underline-offset-4"
                >
                    {t('contacts.create.openExisting')}
                </Link>
            </AlertDescription>
        </Alert>
    );
}
