'use client';

import { useMemo, useState, useTransition } from 'react';
import { Ban, Copy, KeyRound, ListChecks, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import { TextField } from '@/components/forms';
import { newIdempotencyKey, notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { matchesQuery } from '@/lib/search-palette';
import type { ActionResult, ApiKey, Schemas } from '@/lib/types';
import { createApiKeyAction, revokeApiKeyAction } from '../../actions';
import { HelpLink } from '@/components/help-link';

/** The workspace's API base URL with a copy button and a curl sample. */
export function ApiBaseCard({ baseUrl }: { baseUrl: string }) {
    const t = useT();
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(baseUrl);
            toast.success(t('apiKeys.base.copied'));
        } catch {
            // Clipboard access can be refused; the URL stays selectable.
        }
    };
    return (
        <section
            aria-labelledby="api-base-title"
            className="mb-4 grid gap-2 rounded-lg border bg-card p-4"
            data-testid="api-base"
        >
            <h2 id="api-base-title" className="text-sm font-medium">
                {t('apiKeys.base.title')}
            </h2>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <code
                    className="flex min-h-9 min-w-0 flex-1 items-center rounded-md border bg-muted/50 px-3 py-1.5 font-mono text-sm break-all select-all"
                    data-testid="api-base-url"
                >
                    {baseUrl}
                </code>
                <Button
                    variant="outline"
                    className="h-9 shrink-0"
                    onClick={copy}
                >
                    <Copy /> {t('apiKeys.base.copy')}
                </Button>
            </div>
            <p className="text-xs text-muted-foreground">
                {t('apiKeys.base.description')}
            </p>
            <p className="text-xs font-medium">{t('apiKeys.base.sample')}</p>
            <pre className="overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-xs">
                {`curl ${baseUrl}/api-keys/whoami \\\n  -H "Authorization: Bearer msk_live_…"`}
            </pre>
        </section>
    );
}

export function ApiKeyTable({ keys }: { keys: ApiKey[] }) {
    const t = useT();
    const ask = useConfirm();
    const formatDateTime = useFormatDateTime();
    const [pending, startTransition] = useTransition();

    const revokeOne = async (k: ApiKey) => {
        const ok = await ask({
            title: t('apiKeys.revokeOneTitle', { name: k.name }),
            description: t('apiKeys.revokeOneText', {
                used: k.last_used_at
                    ? formatDateTime(k.last_used_at)
                    : t('apiKeys.neverUsed'),
            }),
            confirmLabel: t('apiKeys.revoke'),
            destructive: true,
        });
        if (!ok) return;
        startTransition(
            async () => void notify(await revokeApiKeyAction(k.id)),
        );
    };
    const revokeMany = async (ids: string[], clear: () => void) => {
        const ok = await ask({
            title: t('apiKeys.revokeManyTitle', { count: ids.length }),
            confirmLabel: t('apiKeys.revoke'),
            destructive: true,
        });
        if (!ok) return;
        startTransition(async () => {
            let revoked = 0;
            for (const id of ids) {
                const r = await revokeApiKeyAction(id);
                if (!r.ok) {
                    void notify(r);
                    break;
                }
                revoked++;
            }
            if (revoked > 0) {
                toast.success(t('apiKeys.revokedMany', { count: revoked }));
                clear();
            }
        });
    };

    return (
        <ClientDataTable
            rows={keys}
            rowId={(k) => k.id}
            storageKey="api-keys"
            initialSort="name"
            searchText={(k) => `${k.name} ${k.prefix} ${k.scopes.join(' ')}`}
            searchPlaceholder={t('table.search')}
            empty={
                <Empty className="py-12">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <KeyRound />
                        </EmptyMedia>
                        <EmptyTitle>{t('apiKeys.empty')}</EmptyTitle>
                        <EmptyDescription>
                            {t('apiKeys.emptyHint')}
                        </EmptyDescription>
                    </EmptyHeader>
                    <HelpLink article="api-keys-and-webhooks" />
                </Empty>
            }
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            selectable
            bulkActions={(ids, clear) => (
                <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => void revokeMany(ids, clear)}
                >
                    {pending ? <Spinner /> : <Ban />}
                    {t('apiKeys.revoke')}
                </Button>
            )}
            columns={[
                {
                    id: 'name',
                    header: t('apiKeys.columns.name'),
                    hideable: false,
                    sortValue: (k) => k.name,
                    cell: (k) => (
                        <div className="min-w-0">
                            <div className="font-medium">{k.name}</div>
                            <div className="font-mono text-xs text-muted-foreground">
                                {k.prefix}…
                            </div>
                        </div>
                    ),
                },
                {
                    id: 'scopes',
                    header: t('apiKeys.columns.scopes'),
                    sortValue: (k) => k.scopes.length,
                    cell: (k) => (
                        <div className="flex max-w-xs flex-wrap gap-1">
                            {k.scopes.map((s) => (
                                <Badge
                                    key={s}
                                    variant="outline"
                                    className="font-mono text-xs"
                                >
                                    {s}
                                </Badge>
                            ))}
                        </div>
                    ),
                },
                {
                    id: 'lastUsed',
                    header: t('apiKeys.columns.lastUsed'),
                    sortValue: (k) => k.last_used_at,
                    cell: (k) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(k.last_used_at)}
                        </span>
                    ),
                },
                {
                    id: 'expires',
                    header: t('apiKeys.columns.expires'),
                    sortValue: (k) => k.expires_at,
                    cell: (k) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {k.expires_at
                                ? formatDateTime(k.expires_at)
                                : t('apiKeys.never')}
                        </span>
                    ),
                },
            ]}
            rowActions={(k) => (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => void revokeOne(k)}
                >
                    {t('apiKeys.revoke')}
                </Button>
            )}
            rowMenu={(k) => [
                [
                    {
                        id: 'revoke',
                        label: t('apiKeys.revoke'),
                        icon: Ban,
                        danger: true,
                        disabled: pending,
                        run: () => void revokeOne(k),
                    },
                ],
            ]}
        />
    );
}

type Scope = {
    key: string;
    description: string;
    /** The extension the scope needs, when it is not active. */
    locked?: string | null;
};

/** The scopes by area (the part of the key before the dot), sorted by name. */
function groupScopes(
    scopes: Scope[],
    areaName: (area: string) => string,
    query: string,
): { area: string; name: string; scopes: Scope[] }[] {
    const by = new Map<string, Scope[]>();
    for (const s of scopes) {
        const area = s.key.split('.')[0]!;
        if (!matchesQuery(query, s.key, s.description, areaName(area)))
            continue;
        by.set(area, [...(by.get(area) ?? []), s]);
    }
    return [...by]
        .map(([area, list]) => ({ area, name: areaName(area), scopes: list }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

/** The new key form in a side sheet: name, lifetime, then grouped scopes. */
export function CreateKeyDialog({ scopes }: { scopes: Scope[] }) {
    const t = useT();
    const { guard } = useReauth();
    const [open, setOpen] = useState(false);
    const [idem, setIdem] = useState(newIdempotencyKey);
    const [pending, startTransition] = useTransition();
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [query, setQuery] = useState('');
    const [result, setResult] = useState<ActionResult<
        Schemas['ApiKeyCreated']
    > | null>(null);
    const created = result?.ok ? result.data : null;
    const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};
    const groups = useMemo(
        () =>
            groupScopes(
                scopes,
                (a) => {
                    const key = `users.areas.${a}` as MessageKey;
                    const name = t(key);
                    return name === key ? a : name;
                },
                query,
            ),
        [scopes, query, t],
    );
    const toggle = (keys: string[], on: boolean) =>
        setSelected((p) => {
            const next = new Set(p);
            for (const k of keys)
                if (on) next.add(k);
                else next.delete(k);
            return next;
        });

    const submit = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        form.set('idempotency_key', idem);
        for (const k of selected) form.append('scopes', k);
        startTransition(async () => {
            const r = await guard(() => createApiKeyAction(null, form));
            setResult(r);
            if (!r.ok) void notify(r);
        });
    };

    // A started form is not lost by a click beside it.
    const [named, setNamed] = useState(false);
    const dirty = !created && (named || selected.size > 0);
    return (
        <Sheet
            modal
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (!o) {
                    setResult(null);
                    setSelected(new Set());
                    setNamed(false);
                    setQuery('');
                    setIdem(newIdempotencyKey());
                }
            }}
        >
            <SheetTrigger asChild>
                <Button shortcut="n">
                    <Plus /> {t('apiKeys.create.button')}
                </Button>
            </SheetTrigger>
            <SheetContent
                className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
                onInteractOutside={(e) => {
                    if (dirty) e.preventDefault();
                }}
            >
                <SheetHeader className="border-b pr-12">
                    <SheetTitle className="text-lg font-semibold">
                        {t('apiKeys.create.title')}
                    </SheetTitle>
                    <SheetDescription>
                        {t('apiKeys.create.description')}
                    </SheetDescription>
                </SheetHeader>
                {created ? (
                    <div className="space-y-3 p-4 text-sm sm:p-6">
                        <Alert>
                            <AlertDescription>
                                {t('apiKeys.create.copyNow')}
                            </AlertDescription>
                        </Alert>
                        <div className="flex gap-2">
                            <Input
                                readOnly
                                value={created.secret}
                                className="font-mono text-xs"
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label={t('apiKeys.create.copyKey')}
                                onClick={() => {
                                    void navigator.clipboard.writeText(
                                        created.secret,
                                    );
                                    toast.success(
                                        t('apiKeys.create.keyCopied'),
                                    );
                                }}
                            >
                                <Copy />
                            </Button>
                        </div>
                        <Button
                            className="w-full"
                            onClick={() => setOpen(false)}
                        >
                            {t('apiKeys.create.done')}
                        </Button>
                    </div>
                ) : (
                    <form
                        onSubmit={submit}
                        className="flex min-h-0 flex-1 flex-col"
                    >
                        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
                            <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
                                <TextField
                                    label={t('apiKeys.create.name')}
                                    name="name"
                                    required
                                    autoFocus
                                    maxLength={100}
                                    onChange={(e) =>
                                        setNamed(e.target.value !== '')
                                    }
                                    placeholder={t(
                                        'apiKeys.create.namePlaceholder',
                                    )}
                                    error={errors.name}
                                />
                                <Field>
                                    <FieldLabel htmlFor="field-expires_in_days">
                                        {t('apiKeys.create.expiresAfter')}
                                    </FieldLabel>
                                    <NumberField
                                        id="field-expires_in_days"
                                        name="expires_in_days"
                                        min={1}
                                        max={3650}
                                        allowEmpty
                                    />
                                    <FieldDescription>
                                        {t('apiKeys.create.expiresHint')}
                                    </FieldDescription>
                                </Field>
                            </div>
                            <fieldset className="space-y-3">
                                <legend className="mb-3 text-sm font-medium">
                                    {t('apiKeys.create.scopes')}
                                </legend>
                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="relative min-w-0 flex-1">
                                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            type="search"
                                            className="pl-9"
                                            placeholder={t(
                                                'apiKeys.create.search',
                                            )}
                                            aria-label={t(
                                                'apiKeys.create.search',
                                            )}
                                            value={query}
                                            onChange={(e) =>
                                                setQuery(e.target.value)
                                            }
                                        />
                                    </div>
                                    <Badge
                                        variant={
                                            selected.size
                                                ? 'secondary'
                                                : 'outline'
                                        }
                                        className="gap-1"
                                    >
                                        <ListChecks className="size-3.5" />
                                        {t('apiKeys.create.selectedCount', {
                                            count: selected.size,
                                        })}
                                    </Badge>
                                </div>
                                {errors.scopes && (
                                    <p
                                        role="alert"
                                        className="text-sm text-destructive"
                                    >
                                        {errors.scopes}
                                    </p>
                                )}
                                {groups.length === 0 && (
                                    <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                                        {t('table.noMatch')}
                                    </p>
                                )}
                                {groups.map((g) => (
                                    <ScopeGroup
                                        key={g.area}
                                        {...g}
                                        selected={selected}
                                        onToggle={toggle}
                                    />
                                ))}
                            </fieldset>
                        </div>
                        <footer className="flex justify-end gap-2 border-t bg-muted/30 p-4">
                            <Button
                                type="submit"
                                disabled={pending || selected.size === 0}
                            >
                                {pending && <Spinner />}{' '}
                                {t('apiKeys.create.button')}
                            </Button>
                        </footer>
                    </form>
                )}
            </SheetContent>
        </Sheet>
    );
}

function ScopeGroup({
    area,
    name,
    scopes,
    selected,
    onToggle,
}: {
    area: string;
    name: string;
    scopes: Scope[];
    selected: Set<string>;
    onToggle: (keys: string[], on: boolean) => void;
}) {
    const t = useT();
    const open = scopes.filter((s) => !s.locked).map((s) => s.key);
    const on = open.filter((k) => selected.has(k)).length;
    return (
        <section
            className="overflow-hidden rounded-xl border bg-card"
            data-testid={`scope-group-${area}`}
        >
            <header className="flex items-center gap-3 border-b bg-muted/30 px-4 py-2.5">
                <Checkbox
                    checked={
                        on === 0
                            ? false
                            : on === open.length
                              ? true
                              : 'indeterminate'
                    }
                    disabled={open.length === 0}
                    aria-label={`${t('webhooks.form.selectAll')}: ${name}`}
                    onCheckedChange={() => onToggle(open, on < open.length)}
                />
                <h3 className="flex-1 text-sm font-semibold">{name}</h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                    {t('webhooks.form.groupCount', {
                        selected: on,
                        total: scopes.length,
                    })}
                </span>
            </header>
            <ul className="divide-y">
                {scopes.map((s) => (
                    <li
                        key={s.key}
                        className="flex items-start gap-3 px-4 py-2.5"
                    >
                        <Checkbox
                            id={`scope-${s.key}`}
                            className="mt-0.5"
                            checked={selected.has(s.key)}
                            disabled={!!s.locked}
                            onCheckedChange={(v) => onToggle([s.key], !!v)}
                        />
                        <Label
                            htmlFor={`scope-${s.key}`}
                            className="grid min-w-0 flex-1 gap-0.5 font-normal"
                        >
                            {s.description !== s.key && (
                                <span className="text-sm">{s.description}</span>
                            )}
                            <span className="font-mono text-xs text-muted-foreground">
                                {s.key}
                            </span>
                            {s.locked && (
                                <span className="text-xs text-amber-700 dark:text-amber-400">
                                    {t('apiKeys.requiresExtension', {
                                        extension: s.locked,
                                    })}
                                </span>
                            )}
                        </Label>
                    </li>
                ))}
            </ul>
        </section>
    );
}
