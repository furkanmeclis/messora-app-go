'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
    Bot,
    CheckCheck,
    ChevronsUpDown,
    CircleCheck,
    Hourglass,
    Megaphone,
    MessageSquare,
    MessageSquareDashed,
    MousePointerClick,
    Search,
    SmilePlus,
    Store,
    Tag,
    UserPlus,
    UserX,
    Zap,
} from 'lucide-react';
import { ExtensionIcon } from '@/components/extension-icon';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useT } from '@/i18n/client';
import { fold } from '@/i18n/text';
import type { AutomationTriggerType } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    type ExtensionPoints,
    findPoint,
    mk,
    pointName,
    triggerGroups,
    triggerTitle,
} from './model';

/** Icons of Messora's own triggers. */
const TRIGGER_ICONS: Record<
    string,
    React.ComponentType<{ className?: string }>
> = {
    message_received: MessageSquare,
    new_contact: UserPlus,
    tag_added: Tag,
    message_status: CheckCheck,
    conversation_closed: CircleCheck,
    subscription_request: UserX,
    window_closing: Hourglass,
    no_reply: MessageSquareDashed,
    campaign_reply: Megaphone,
    reaction: SmilePlus,
    template_button: MousePointerClick,
    ai_escalation: Bot,
};

/** A built-in trigger's icon, or the extension's logo for its events. */
export function TriggerIcon({
    type,
    iconSvg,
    className,
}: {
    type: string;
    iconSvg?: string | null;
    className?: string;
}) {
    if (type === 'extension_event') {
        return (
            <ExtensionIcon
                svg={iconSvg}
                className={cn('size-9 rounded-lg', className)}
            />
        );
    }
    const Icon = TRIGGER_ICONS[type] ?? Zap;
    return (
        <span
            className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary',
                className,
            )}
        >
            <Icon className="size-4" />
        </span>
    );
}

/** What the picker hands back: a built-in type, or one extension's event. */
export type TriggerPick =
    | { type: Exclude<AutomationTriggerType, 'extension_event'> }
    | { type: 'extension_event'; extension: string; event: string };

type Item = {
    key: string;
    pick: TriggerPick;
    title: string;
    description?: string;
    iconSvg?: string;
    search: string;
};

/**
 * The trigger of an automation as one choice: a button showing what starts
 * it, opening a searchable dialog with Messora's triggers first and then
 * one group per installed extension with its events
 * ("WooCommerce → Order created"). The chosen event's options (store,
 * status …) are edited below it, in the trigger form.
 */
export function TriggerPicker({
    type,
    extension,
    event,
    extensions,
    onPick,
    disabled,
    error,
}: {
    type: AutomationTriggerType;
    extension: string;
    event: string;
    extensions: readonly ExtensionPoints[];
    onPick: (pick: TriggerPick) => void;
    disabled?: boolean;
    error?: string;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');

    const groups = useMemo(() => {
        return triggerGroups(extensions).map((g) => {
            if (g.kind === 'builtin') {
                return {
                    id: 'builtin',
                    title: t('automations.picker.builtin'),
                    iconSvg: undefined as string | undefined,
                    items: g.types.map((v): Item => ({
                        key: v,
                        pick: { type: v } as TriggerPick,
                        title: t(mk(`automations.triggers.${v}.label`)),
                        description: t(
                            mk(`automations.triggers.${v}.description`),
                        ),
                        search: '',
                    })),
                };
            }
            return {
                id: g.ext.extension,
                title: g.ext.name || g.ext.extension,
                iconSvg: g.ext.icon_svg || undefined,
                items: g.events.map((p): Item => ({
                    key: `${g.ext.extension}/${p.id}`,
                    pick: {
                        type: 'extension_event',
                        extension: g.ext.extension,
                        event: p.id,
                    },
                    title: pointName(g.ext, p.label, true),
                    description: p.description ?? undefined,
                    iconSvg: g.ext.icon_svg || undefined,
                    search: `${g.ext.name} ${g.ext.extension} ${p.id}`,
                })),
            };
        });
    }, [extensions, t]);

    const q = fold(query.trim());
    const shown = groups
        .map((g) => ({
            ...g,
            items: q
                ? g.items.filter((i) =>
                      fold(
                          `${g.title} ${i.title} ${i.description ?? ''} ${i.search}`,
                      ).includes(q),
                  )
                : g.items,
        }))
        .filter((g) => g.items.length > 0);

    const currentKey =
        type === 'extension_event' ? `${extension}/${event}` : type;
    const found =
        type === 'extension_event'
            ? findPoint(extensions, 'triggers', extension, event)
            : undefined;
    const ext = extensions.find((e) => e.extension === extension);
    const title = triggerTitle(type, { extension, event }, t, extensions);
    const description =
        type === 'extension_event'
            ? found
                ? (found.point.description ?? '')
                : extension && event
                  ? t('automations.picker.notInstalled')
                  : t('automations.picker.chooseEvent')
            : t(mk(`automations.triggers.${type}.description`));

    const choose = (pick: TriggerPick) => {
        onPick(pick);
        setOpen(false);
        setQuery('');
    };
    const first = shown[0]?.items[0];
    const hasExtensionEvents = groups.length > 1;

    return (
        <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="trigger-type">
                {t('automations.trigger.when')}
            </FieldLabel>
            <button
                id="trigger-type"
                type="button"
                disabled={disabled}
                data-testid="trigger-picker"
                aria-haspopup="dialog"
                aria-describedby={error ? 'trigger-type-error' : undefined}
                onClick={() => setOpen(true)}
                className={cn(
                    'flex w-full items-start gap-3 rounded-lg border bg-background p-3 text-left shadow-xs transition-colors hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                    error && 'border-destructive',
                )}
            >
                <TriggerIcon type={type} iconSvg={ext?.icon_svg} />
                <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-tight font-medium">
                        {title}
                    </span>
                    {description && (
                        <span className="mt-0.5 line-clamp-3 block text-xs text-muted-foreground">
                            {description}
                        </span>
                    )}
                </span>
                {!disabled && (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                        {t('automations.picker.change')}
                        <ChevronsUpDown className="size-3.5" />
                    </span>
                )}
            </button>
            {error && (
                <p
                    id="trigger-type-error"
                    role="alert"
                    className="text-sm text-destructive"
                >
                    {error}
                </p>
            )}
            <Dialog
                open={open}
                onOpenChange={(o) => {
                    setOpen(o);
                    if (!o) setQuery('');
                }}
            >
                <DialogContent
                    className="flex max-h-[min(44rem,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-2xl"
                    data-testid="trigger-picker-dialog"
                >
                    <DialogHeader className="border-b p-4 pr-12">
                        <DialogTitle>
                            {t('automations.picker.title')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('automations.picker.description')}
                        </DialogDescription>
                        <div className="relative mt-1">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                autoFocus
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && first) {
                                        e.preventDefault();
                                        choose(first.pick);
                                    }
                                }}
                                placeholder={t('automations.picker.search')}
                                aria-label={t('automations.picker.search')}
                                className="pl-8"
                            />
                        </div>
                    </DialogHeader>
                    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
                        {shown.length === 0 && (
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                {t('automations.picker.empty', {
                                    query: query.trim(),
                                })}
                            </p>
                        )}
                        {shown.map((g) => (
                            <section
                                key={g.id}
                                aria-labelledby={`trigger-group-${g.id}`}
                                data-testid="trigger-group"
                            >
                                <h3
                                    id={`trigger-group-${g.id}`}
                                    className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
                                >
                                    {g.id === 'builtin' ? (
                                        <Zap className="size-3.5" />
                                    ) : (
                                        <ExtensionIcon
                                            svg={g.iconSvg}
                                            className="size-5 rounded"
                                        />
                                    )}
                                    {g.title}
                                </h3>
                                <ul className="grid gap-2 sm:grid-cols-2">
                                    {g.items.map((i) => {
                                        const selected = i.key === currentKey;
                                        return (
                                            <li key={i.key}>
                                                <button
                                                    type="button"
                                                    data-testid="trigger-option"
                                                    data-trigger={i.key}
                                                    aria-pressed={selected}
                                                    onClick={() =>
                                                        choose(i.pick)
                                                    }
                                                    className={cn(
                                                        'flex h-full w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                                                        selected &&
                                                            'border-primary bg-primary/5 ring-1 ring-primary/30',
                                                    )}
                                                >
                                                    <TriggerIcon
                                                        type={i.pick.type}
                                                        iconSvg={i.iconSvg}
                                                        className="size-8"
                                                    />
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block text-sm leading-tight font-medium">
                                                            {i.title}
                                                        </span>
                                                        {i.description && (
                                                            <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                                                                {i.description}
                                                            </span>
                                                        )}
                                                    </span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ))}
                        {!hasExtensionEvents && !q && (
                            <div className="flex items-start gap-3 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                                <Store className="mt-0.5 size-4 shrink-0" />
                                <p>
                                    {t('automations.picker.noExtensions')}{' '}
                                    <Button
                                        asChild
                                        variant="link"
                                        className="h-auto p-0"
                                    >
                                        <Link href="/market">
                                            {t('automations.picker.openMarket')}
                                        </Link>
                                    </Button>
                                </p>
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </Field>
    );
}
