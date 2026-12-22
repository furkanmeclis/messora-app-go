'use client';

import { useState, useTransition } from 'react';
import { Eye, Puzzle } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { ExtensionIcon } from '@/components/extension-icon';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import {
    setExtensionStateAction,
    updateExtensionAction,
} from '../../extension-actions';
import {
    CsvButton,
    DetailSheet,
    EmptyState,
    type AdminClientColumn,
} from '../admin-table';

type Ext = Schemas['PlatformExtension'];
type State = Schemas['ExtensionVersionState'];

const STATES: State[] = ['draft', 'live', 'disabled'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every published extension; a row opens its versions and rollout. */
export function ExtensionsAdmin({ extensions }: { extensions: Ext[] }) {
    const t = useT();
    const [open, setOpen] = useState<string | null>(null);
    const ext = extensions.find((e) => e.key === open) ?? null;
    const columns: AdminClientColumn<Ext>[] = [
        {
            id: 'name',
            header: t('market.admin.columns.name'),
            hideable: false,
            sortValue: (e) => e.name,
            csv: (e) => e.key,
            cell: (e) => (
                <div className="flex min-w-0 items-center gap-3">
                    <ExtensionIcon svg={e.icon_svg} className="size-8" />
                    <div className="min-w-0">
                        <div className="font-medium">{e.name}</div>
                        <code className="text-xs text-muted-foreground">
                            {e.key}
                        </code>
                    </div>
                </div>
            ),
        },
        {
            id: 'kind',
            header: t('market.admin.columns.kind'),
            sortValue: (e) => e.kind,
            csv: (e) => e.kind,
            cell: (e) => (
                <Badge variant="outline">
                    {t(`market.kinds.${e.kind}` as MessageKey)}
                </Badge>
            ),
        },
        {
            id: 'runtime',
            header: t('market.admin.columns.runtime'),
            csv: (e) => e.runtime,
            cell: (e) => t(`market.admin.runtime.${e.runtime}` as MessageKey),
        },
        {
            id: 'live',
            header: t('market.admin.columns.live'),
            csv: (e) => e.versions.find((v) => v.state === 'live')?.version,
            cell: (e) =>
                e.versions.find((v) => v.state === 'live')?.version ?? (
                    <span className="text-muted-foreground">—</span>
                ),
        },
        {
            id: 'rollout',
            header: t('market.admin.rollout'),
            csv: (e) => e.rollout,
            cell: (e) => (
                <span className="text-sm whitespace-nowrap">
                    {e.rollout === 'all'
                        ? t('market.admin.rolloutAll')
                        : t('market.admin.workspacesCount', {
                              count: e.workspaces.length,
                          })}
                    {e.featured && (
                        <Badge variant="secondary" className="ml-2">
                            {t('market.admin.featured')}
                        </Badge>
                    )}
                </span>
            ),
        },
        {
            id: 'installs',
            header: t('market.admin.installs'),
            className: 'text-right',
            sortValue: (e) => e.installs,
            csv: (e) => e.installs,
            cell: (e) => <span className="tabular-nums">{e.installs}</span>,
        },
    ];
    return (
        <div data-testid="admin-extensions">
            <ClientDataTable
                rows={extensions}
                columns={columns}
                rowId={(e) => e.key}
                storageKey="admin:extensions"
                initialSort="name"
                rowTestId="admin-extension-row"
                searchText={(e) => `${e.name} ${e.key}`}
                searchPlaceholder={t('market.admin.search')}
                onRowClick={(e) => setOpen(e.key)}
                rowMenu={(e) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(e.key),
                        },
                    ],
                ]}
                toolbar={
                    <CsvButton
                        rows={extensions}
                        columns={columns}
                        name="extensions"
                    />
                }
                empty={
                    <EmptyState
                        icon={<Puzzle />}
                        title={t('market.admin.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
            <DetailSheet
                open={ext !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={ext?.name}
                description={
                    ext && (
                        <span className="flex flex-wrap items-center gap-1.5">
                            <code className="text-xs">{ext.key}</code>
                            <Badge variant="outline">
                                {t(`market.kinds.${ext.kind}` as MessageKey)}
                            </Badge>
                            <Badge variant="outline">
                                {t(
                                    `market.admin.runtime.${ext.runtime}` as MessageKey,
                                )}
                            </Badge>
                            <Badge variant="secondary">
                                {t('market.admin.installs')}: {ext.installs}
                            </Badge>
                        </span>
                    )
                }
            >
                {ext && <ExtensionDetail key={ext.key} ext={ext} />}
            </DetailSheet>
        </div>
    );
}

/** One extension: featured, rollout, workspaces and its versions. */
function ExtensionDetail({ ext }: { ext: Ext }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [pending, start] = useTransition();
    const [featured, setFeatured] = useState(ext.featured);
    const [rollout, setRollout] = useState(ext.rollout);
    const [ids, setIds] = useState(ext.workspaces.map((w) => w.id).join('\n'));

    const parsedIds = ids
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const idsValid = parsedIds.every((id) => UUID.test(id));

    const save = () =>
        start(async () => {
            notify(
                await updateExtensionAction(ext.key, {
                    featured,
                    rollout,
                    workspace_ids: parsedIds,
                }),
            );
        });
    const setState = (version: string, state: State) =>
        start(async () => {
            notify(await setExtensionStateAction(ext.key, version, state));
        });

    return (
        <div
            className="space-y-6"
            data-testid="admin-extension"
            data-extension-key={ext.key}
        >
            <div className="grid gap-4">
                <div className="flex items-center gap-2">
                    <Switch
                        id={`featured-${ext.key}`}
                        checked={featured}
                        onCheckedChange={setFeatured}
                    />
                    <Label htmlFor={`featured-${ext.key}`}>
                        {t('market.admin.featured')}
                    </Label>
                </div>
                <div className="space-y-1.5">
                    <Label>{t('market.admin.rollout')}</Label>
                    <Select
                        value={rollout}
                        onValueChange={(v) => setRollout(v as Ext['rollout'])}
                    >
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">
                                {t('market.admin.rolloutAll')}
                            </SelectItem>
                            <SelectItem value="workspaces">
                                {t('market.admin.rolloutWorkspaces')}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1.5">
                    {rollout === 'workspaces' && (
                        <>
                            <Label htmlFor={`ids-${ext.key}`}>
                                {t('market.admin.workspaceIds')}
                            </Label>
                            <Textarea
                                id={`ids-${ext.key}`}
                                rows={3}
                                value={ids}
                                onChange={(e) => setIds(e.target.value)}
                                aria-invalid={!idsValid}
                                className="font-mono text-xs"
                            />
                            <p className="text-xs text-muted-foreground">
                                {t('market.admin.workspaceIdsHint')}
                                {ext.workspaces.length > 0 &&
                                    ` ${ext.workspaces.map((w) => w.name || w.id).join(', ')}`}
                            </p>
                        </>
                    )}
                </div>
                <Button
                    onClick={save}
                    disabled={pending || !idsValid}
                    className="justify-self-start"
                >
                    {pending && <Spinner />}
                    {t('market.admin.save')}
                </Button>
            </div>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>{t('market.admin.version')}</TableHead>
                        <TableHead>{t('market.admin.state')}</TableHead>
                        <TableHead>{t('market.admin.published')}</TableHead>
                        <TableHead>{t('market.admin.installs')}</TableHead>
                        <TableHead>{t('market.admin.hash')}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {ext.versions.map((v) => (
                        <TableRow key={v.version}>
                            <TableCell className="font-medium">
                                {v.version}
                            </TableCell>
                            <TableCell>
                                <Select
                                    value={v.state}
                                    onValueChange={(s) =>
                                        setState(v.version, s as State)
                                    }
                                    disabled={pending}
                                >
                                    <SelectTrigger
                                        className="w-36"
                                        data-testid="admin-extension-state"
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {STATES.map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {t(
                                                    `market.admin.states.${s}` as MessageKey,
                                                )}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </TableCell>
                            <TableCell>
                                {formatDateTime(v.published_at)}
                            </TableCell>
                            <TableCell>{v.installs}</TableCell>
                            <TableCell>
                                <code className="text-xs">
                                    {v.content_hash.slice(0, 12)}
                                </code>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
