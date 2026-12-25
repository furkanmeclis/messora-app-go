'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
    ArrowRight,
    BookOpen,
    FileText,
    KeyRound,
    Pencil,
    Phone,
    Webhook,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
} from '@/components/ui/field';
import { NumberField } from '@/components/ui/number-field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import { companyNameOptions, templateChange } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { saveTemplateAction, saveThresholdAction } from '../actions';

type Template = Schemas['PartnerTemplate'];

const AUTO = '__auto__';
const CATEGORIES = new Set(['MARKETING', 'UTILITY', 'AUTHENTICATION']);

export function TariffCard({
    templates,
    manage,
}: {
    templates: Template[];
    manage: boolean;
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const [editing, setEditing] = useState<Template | null>(null);
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.settings.tariff.title')}</CardTitle>
                <CardDescription>
                    {t('provider.settings.tariff.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ClientDataTable
                    rows={templates}
                    rowId={(x) => `${x.account_id}:${x.name}:${x.language}`}
                    storageKey="partner-tariff"
                    initialSort="template"
                    pageSize={25}
                    rowTestId="partner-tariff-row"
                    searchText={(x) =>
                        `${x.name} ${x.language} ${x.category} ${x.account_name}`
                    }
                    searchPlaceholder={t('table.search')}
                    onRowClick={manage ? setEditing : undefined}
                    empty={
                        <Empty className="py-10">
                            <EmptyHeader>
                                <EmptyMedia variant="icon">
                                    <FileText />
                                </EmptyMedia>
                                <EmptyTitle>
                                    {t('provider.settings.tariff.empty')}
                                </EmptyTitle>
                            </EmptyHeader>
                        </Empty>
                    }
                    rowActions={
                        manage
                            ? (x) => (
                                  <Button
                                      size="icon"
                                      variant="ghost"
                                      aria-label={t(
                                          'provider.settings.tariff.edit',
                                      )}
                                      onClick={() => setEditing(x)}
                                  >
                                      <Pencil />
                                  </Button>
                              )
                            : undefined
                    }
                    columns={[
                        {
                            id: 'template',
                            header: t(
                                'provider.settings.tariff.columns.template',
                            ),
                            hideable: false,
                            sortValue: (x) => `${x.name} ${x.language}`,
                            cell: (x) => (
                                <div className="min-w-0">
                                    <div className="truncate font-medium">
                                        {x.name}
                                        <span className="ml-1.5 text-xs text-muted-foreground">
                                            {x.language}
                                        </span>
                                    </div>
                                    <div className="truncate text-xs text-muted-foreground">
                                        {x.account_name}
                                    </div>
                                </div>
                            ),
                        },
                        {
                            id: 'category',
                            header: t(
                                'provider.settings.tariff.columns.category',
                            ),
                            sortValue: (x) => x.category,
                            cell: (x) => (
                                <Badge variant="outline">
                                    {CATEGORIES.has(x.category)
                                        ? t(
                                              `templates.categories.${x.category as 'UTILITY'}`,
                                          )
                                        : x.category}
                                </Badge>
                            ),
                        },
                        {
                            id: 'credits',
                            header: t(
                                'provider.settings.tariff.columns.credits',
                            ),
                            sortValue: (x) => x.credits,
                            cell: (x) => (
                                <span className="text-sm whitespace-nowrap">
                                    <span className="font-medium tabular-nums">
                                        {fmtNumber(x.credits)}
                                    </span>
                                    <span className="ml-1.5 text-xs text-muted-foreground">
                                        {t(
                                            `provider.settings.tariff.sources.${x.cost_source}`,
                                        )}
                                    </span>
                                </span>
                            ),
                        },
                        {
                            id: 'company',
                            header: t(
                                'provider.settings.tariff.columns.companyName',
                            ),
                            cell: (x) =>
                                x.company_name.variable ? (
                                    <span className="text-sm whitespace-nowrap">
                                        <code className="rounded bg-muted px-1 py-0.5 text-xs">
                                            {x.company_name.variable}
                                        </code>
                                        <span className="ml-1.5 text-xs text-muted-foreground">
                                            {t(
                                                `provider.settings.tariff.companySources.${x.company_name.source}`,
                                            )}
                                        </span>
                                    </span>
                                ) : (
                                    <span className="text-sm text-muted-foreground">
                                        {t('provider.settings.tariff.none')}
                                    </span>
                                ),
                        },
                    ]}
                />
            </CardContent>
            {editing && (
                <TemplateDialog
                    template={editing}
                    onClose={() => setEditing(null)}
                />
            )}
        </Card>
    );
}

function TemplateDialog({
    template,
    onClose,
}: {
    template: Template;
    onClose: () => void;
}) {
    const t = useT();
    const [credits, setCredits] = useState<number | null>(template.credits);
    const mapped =
        template.company_name.source === 'mapped'
            ? template.company_name.variable
            : null;
    const [variable, setVariable] = useState<string>(mapped ?? AUTO);
    const [pending, startTransition] = useTransition();
    const options = companyNameOptions(template);
    const save = () =>
        startTransition(async () => {
            const change = templateChange(template, {
                credits,
                variable: variable === AUTO ? null : variable,
            });
            if (Object.keys(change).length === 0) {
                onClose();
                return;
            }
            if (notify(await saveTemplateAction(template.name, change)))
                onClose();
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('provider.settings.tariff.editTitle', {
                            name: template.name,
                            language: template.language,
                        })}
                    </DialogTitle>
                    <DialogDescription>
                        {template.account_name}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        save();
                    }}
                >
                    <FieldGroup>
                        <Field>
                            <FieldLabel htmlFor="partner-tariff-credits">
                                {t('provider.settings.tariff.credits')}
                            </FieldLabel>
                            <NumberField
                                id="partner-tariff-credits"
                                value={credits}
                                onValueChange={setCredits}
                                min={0}
                                max={1_000_000}
                            />
                            <FieldDescription>
                                {t(
                                    template.cost_source === 'language'
                                        ? 'provider.settings.tariff.creditsHintLanguage'
                                        : 'provider.settings.tariff.creditsHint',
                                    { language: template.language },
                                )}
                            </FieldDescription>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="partner-tariff-variable">
                                {t('provider.settings.tariff.companyName')}
                            </FieldLabel>
                            <Select
                                value={variable}
                                onValueChange={setVariable}
                            >
                                <SelectTrigger
                                    id="partner-tariff-variable"
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={AUTO}>
                                        {t(
                                            'provider.settings.tariff.automatic',
                                        )}
                                    </SelectItem>
                                    {options.map((o) => (
                                        <SelectItem key={o} value={o}>
                                            <code className="text-xs">{o}</code>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <FieldDescription>
                                {t('provider.settings.tariff.companyNameHint')}
                            </FieldDescription>
                        </Field>
                    </FieldGroup>
                    <DialogFooter>
                        <Button
                            type="submit"
                            disabled={pending}
                            data-testid="partner-tariff-save"
                        >
                            {pending && <Spinner />}
                            {t('provider.settings.tariff.save')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ThresholdCard({
    threshold,
    failed,
    manage,
}: {
    threshold: number | null;
    /** Failed sends within 24 hours that cause a warning. */
    failed: number | null;
    manage: boolean;
}) {
    const t = useT();
    const [value, setValue] = useState<number | null>(threshold);
    const [failures, setFailures] = useState<number | null>(failed);
    const [pending, startTransition] = useTransition();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.settings.threshold.title')}</CardTitle>
                <CardDescription>
                    {t('provider.settings.threshold.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form
                    className="grid max-w-md gap-5"
                    onSubmit={(e) => {
                        e.preventDefault();
                        startTransition(async () => {
                            notify(await saveThresholdAction(value, failures));
                        });
                    }}
                >
                    <Field>
                        <FieldLabel htmlFor="partner-default-threshold">
                            {t('provider.settings.threshold.label')}
                        </FieldLabel>
                        <NumberField
                            id="partner-default-threshold"
                            value={value}
                            onValueChange={setValue}
                            min={1}
                            max={1_000_000_000}
                            allowEmpty
                            disabled={!manage}
                            className="w-48"
                        />
                        <FieldDescription>
                            {t('provider.settings.threshold.hint')}
                        </FieldDescription>
                    </Field>
                    <Field>
                        <FieldLabel htmlFor="partner-failed-threshold">
                            {t('provider.settings.threshold.failedLabel')}
                        </FieldLabel>
                        <NumberField
                            id="partner-failed-threshold"
                            value={failures}
                            onValueChange={setFailures}
                            min={1}
                            max={1_000_000}
                            allowEmpty
                            disabled={!manage}
                            className="w-48"
                        />
                        <FieldDescription>
                            {t('provider.settings.threshold.failedHint')}
                        </FieldDescription>
                    </Field>
                    {manage && (
                        <Button
                            type="submit"
                            disabled={pending}
                            className="justify-self-start"
                        >
                            {pending && <Spinner />}
                            {t('provider.settings.threshold.save')}
                        </Button>
                    )}
                </form>
            </CardContent>
        </Card>
    );
}

export function NumbersCard({
    numbers,
    canChange,
}: {
    numbers: Schemas['PartnerNumber'][];
    canChange: boolean;
}) {
    const t = useT();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.settings.numbers.title')}</CardTitle>
                <CardDescription>
                    {t('provider.settings.numbers.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                {numbers.length === 0 ? (
                    <Empty className="py-6">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <Phone />
                            </EmptyMedia>
                            <EmptyDescription>
                                {t('provider.settings.numbers.empty')}
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                ) : (
                    <ul className="divide-y rounded-lg border">
                        {numbers.map((n) => (
                            <li
                                key={n.id}
                                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                            >
                                <div className="min-w-0">
                                    <div className="font-medium tabular-nums">
                                        {n.display_phone_number}
                                    </div>
                                    <div className="truncate text-xs text-muted-foreground">
                                        {n.verified_name} · {n.account_name}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    {n.is_default && (
                                        <Badge variant="secondary">
                                            {t(
                                                'provider.settings.numbers.default',
                                            )}
                                        </Badge>
                                    )}
                                    {n.notification_only ? (
                                        <Badge
                                            variant="outline"
                                            className="border-primary/30 bg-primary/10 text-primary"
                                        >
                                            {t('provider.settings.numbers.on')}
                                        </Badge>
                                    ) : (
                                        <Badge
                                            variant="outline"
                                            className="text-muted-foreground"
                                        >
                                            {t('provider.settings.numbers.off')}
                                        </Badge>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                {canChange && (
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/settings/phone-numbers">
                            {t('provider.settings.numbers.manage')}
                            <ArrowRight />
                        </Link>
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}

export function ConnectCard({
    keys,
    webhooks,
    keysReady,
    webhooksReady,
}: {
    keys: boolean;
    webhooks: boolean;
    /** Their Market extensions are installed. */
    keysReady: boolean;
    webhooksReady: boolean;
}) {
    const t = useT();
    const links = [
        keys && {
            href: '/settings/api-keys',
            icon: KeyRound,
            title: t('provider.settings.connect.keys'),
            hint: t(
                keysReady
                    ? 'provider.settings.connect.keysHint'
                    : 'provider.settings.connect.install',
            ),
        },
        webhooks && {
            href: '/settings/webhooks',
            icon: Webhook,
            title: t('provider.settings.connect.webhooks'),
            hint: t(
                webhooksReady
                    ? 'provider.settings.connect.webhooksHint'
                    : 'provider.settings.connect.install',
            ),
        },
    ].filter(Boolean) as {
        href: string;
        icon: typeof KeyRound;
        title: string;
        hint: string;
    }[];
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.settings.connect.title')}</CardTitle>
                <CardDescription>
                    {t('provider.settings.connect.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-3">
                {links.map((l) => (
                    <Link
                        key={l.href}
                        href={l.href}
                        className="group flex items-start gap-3 rounded-xl border p-4 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <l.icon className="size-4" />
                        </span>
                        <span className="grid gap-0.5">
                            <span className="flex items-center gap-1 font-medium">
                                {l.title}
                                <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                            </span>
                            <span className="text-xs text-muted-foreground">
                                {l.hint}
                            </span>
                        </span>
                    </Link>
                ))}
                <Link
                    href="/docs/partner"
                    target="_blank"
                    prefetch={false}
                    className="group flex items-start gap-3 rounded-xl border p-4 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <BookOpen className="size-4" />
                    </span>
                    <span className="flex items-center gap-1 self-center font-medium">
                        {t('provider.settings.connect.docs')}
                        <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                    </span>
                </Link>
            </CardContent>
        </Card>
    );
}
