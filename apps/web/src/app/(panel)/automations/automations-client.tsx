'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { History, Pencil, Store, Trash2, Workflow } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Switch } from '@/components/ui/switch';
import { useFormatDateTime } from '@/components/display-preferences';
import { useNumbers, useT } from '@/i18n/client';
import { ClientDataTable } from '@/components/client-data-table';
import type { Automation } from '@/lib/types';
import { deleteAutomationAction, setActiveAction } from './actions';
import { describeTrigger, type ExtensionPoints } from './model';
import { HelpLink } from '@/components/help-link';

type Option = { id: string; label: string };

/** "Loading…" for screen readers while a screen loads. */
export function LoadingLabel() {
    const t = useT();
    return <span className="sr-only">{t('common.loading')}</span>;
}

export function AutomationTable({
    automations,
    phones,
    campaigns,
    extensions,
    canManage,
    readyMade,
}: {
    automations: Automation[];
    phones: Option[];
    campaigns: Option[];
    extensions: ExtensionPoints[];
    canManage: boolean;
    /** The Market's shelf of ready-made automations, when reachable. */
    readyMade?: string;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const names = {
        phones: new Map(phones.map((p) => [p.id, p.label])),
        campaigns: new Map(campaigns.map((c) => [c.id, c.label])),
        extensions,
    };
    if (automations.length === 0) {
        return (
            <Empty className="border py-12">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <Workflow />
                    </EmptyMedia>
                    <EmptyTitle>{t('automations.list.emptyTitle')}</EmptyTitle>
                    <EmptyDescription>
                        {t('automations.list.emptyDescription')}
                    </EmptyDescription>
                </EmptyHeader>
                <HelpLink article="automations" />
                {canManage && (
                    <EmptyContent>
                        {readyMade && (
                            <p className="text-sm text-muted-foreground">
                                {t('automations.list.readyMadeHint')}
                            </p>
                        )}
                        <div className="flex flex-wrap justify-center gap-2">
                            {readyMade && (
                                <Button asChild>
                                    <Link href={readyMade}>
                                        <Store />{' '}
                                        {t('automations.list.readyMade')}
                                    </Link>
                                </Button>
                            )}
                            <Button
                                asChild
                                variant={readyMade ? 'outline' : 'default'}
                            >
                                <Link href="/automations/new">
                                    {t('automations.list.createFirst')}
                                </Link>
                            </Button>
                        </div>
                    </EmptyContent>
                )}
            </Empty>
        );
    }
    return (
        <ClientDataTable
            rows={automations}
            rowId={(a) => a.id}
            storageKey="automations"
            rowTestId="automation-row"
            initialSort="name"
            searchText={(a) =>
                `${a.name} ${a.description ?? ''} ${describeTrigger(
                    a.trigger_type,
                    a.trigger,
                    t,
                    names,
                )}`
            }
            searchPlaceholder={t('table.search')}
            noMatch={
                <p className="p-8 text-center text-sm text-muted-foreground">
                    {t('table.noMatch')}
                </p>
            }
            columns={[
                {
                    id: 'name',
                    header: t('automations.list.columns.name'),
                    hideable: false,
                    sortValue: (a) => a.name,
                    cell: (a) => (
                        <div className="max-w-56 min-w-0">
                            <Link
                                href={`/automations/${a.id}`}
                                className="font-medium hover:underline"
                            >
                                {a.name}
                            </Link>
                            {a.description && (
                                <div className="truncate text-xs text-muted-foreground">
                                    {a.description}
                                </div>
                            )}
                        </div>
                    ),
                },
                {
                    id: 'trigger',
                    header: t('automations.list.columns.trigger'),
                    sortValue: (a) =>
                        describeTrigger(a.trigger_type, a.trigger, t, names),
                    cell: (a) => (
                        <div className="max-w-80 text-sm whitespace-normal max-md:min-w-40">
                            {describeTrigger(
                                a.trigger_type,
                                a.trigger,
                                t,
                                names,
                            )}
                        </div>
                    ),
                },
                {
                    id: 'active',
                    header: t('automations.list.columns.active'),
                    sortValue: (a) => (a.active ? 1 : 0),
                    cell: (a) => (
                        <ActiveSwitch automation={a} disabled={!canManage} />
                    ),
                },
                {
                    id: 'runs',
                    header: t('automations.list.columns.runs'),
                    className: 'text-right',
                    sortValue: (a) => a.run_count,
                    cell: (a) => (
                        <span className="tabular-nums">{fmt(a.run_count)}</span>
                    ),
                },
                {
                    id: 'lastRun',
                    header: t('automations.list.columns.lastRun'),
                    sortValue: (a) => a.last_run_at ?? null,
                    cell: (a) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {a.last_run_at
                                ? formatDateTime(a.last_run_at)
                                : t('automations.list.never')}
                        </span>
                    ),
                },
            ]}
            rowActions={(a) => (
                <div className="flex justify-end gap-1">
                    <Button
                        asChild
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t('automations.list.runsOf', {
                            name: a.name,
                        })}
                    >
                        <Link href={`/automations/${a.id}/runs`}>
                            <History />
                        </Link>
                    </Button>
                    <Button
                        asChild
                        size="icon-sm"
                        variant="ghost"
                        aria-label={
                            canManage
                                ? t('automations.list.edit', { name: a.name })
                                : t('automations.list.view', { name: a.name })
                        }
                    >
                        <Link href={`/automations/${a.id}`}>
                            <Pencil />
                        </Link>
                    </Button>
                    {canManage && <DeleteButton automation={a} />}
                </div>
            )}
            rowMenu={(a) => [
                [
                    {
                        id: 'open',
                        label: canManage
                            ? t('automations.list.edit', { name: a.name })
                            : t('automations.list.view', { name: a.name }),
                        icon: Pencil,
                        run: () => router.push(`/automations/${a.id}`),
                    },
                    {
                        id: 'runs',
                        label: t('automations.list.runsOf', { name: a.name }),
                        icon: History,
                        run: () => router.push(`/automations/${a.id}/runs`),
                    },
                ],
            ]}
            onRowClick={(a) => router.push(`/automations/${a.id}`)}
        />
    );
}

export function ActiveSwitch({
    automation,
    disabled,
}: {
    automation: Pick<Automation, 'id' | 'name' | 'active'> &
        Partial<Pick<Automation, 'setup'>>;
    disabled?: boolean;
}) {
    const t = useT();
    const ask = useConfirm();
    const [pending, startTransition] = useTransition();
    const [checked, setChecked] = useState(automation.active);
    const [seen, setSeen] = useState(automation.active);
    // Follow the server value after a refresh.
    if (seen !== automation.active) {
        setSeen(automation.active);
        setChecked(automation.active);
    }
    // An installed preset cannot be turned on before its setup is done.
    const needsSetup = (automation.setup?.length ?? 0) > 0 && !checked;
    return (
        <Switch
            checked={checked}
            disabled={disabled || pending || needsSetup}
            title={needsSetup ? t('automations.setup.blocksActive') : undefined}
            data-testid={needsSetup ? 'needs-setup-switch' : undefined}
            aria-label={t('automations.list.activeLabel', {
                name: automation.name,
            })}
            onCheckedChange={async (v) => {
                // It starts to write to customers: never by a stray or a
                // double click.
                if (
                    v &&
                    !(await ask({
                        title: t('automations.list.turnOnTitle', {
                            name: automation.name,
                        }),
                        description: t('automations.list.turnOnBody'),
                        confirmLabel: t('automations.list.turnOn'),
                    }))
                )
                    return;
                setChecked(v);
                startTransition(async () => {
                    if (!notify(await setActiveAction(automation.id, v))) {
                        setChecked(!v);
                    }
                });
            }}
        />
    );
}

export function DeleteButton({
    automation,
    redirectTo,
    withLabel,
}: {
    automation: Pick<Automation, 'id' | 'name'>;
    redirectTo?: string;
    withLabel?: boolean;
}) {
    const t = useT();
    const ask = useConfirm();
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const onClick = async () => {
        const ok = await ask({
            title: t('automations.delete.title', { name: automation.name }),
            description: t('automations.delete.description'),
            confirmLabel: t('common.delete'),
            destructive: true,
        });
        if (!ok) return;
        startTransition(async () => {
            const done = notify(await deleteAutomationAction(automation.id));
            if (done && redirectTo) router.push(redirectTo);
        });
    };
    return withLabel ? (
        <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onClick}
        >
            <Trash2 /> {t('common.delete')}
        </Button>
    ) : (
        <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={pending}
            aria-label={t('automations.delete.label', {
                name: automation.name,
            })}
            onClick={onClick}
        >
            <Trash2 />
        </Button>
    );
}
