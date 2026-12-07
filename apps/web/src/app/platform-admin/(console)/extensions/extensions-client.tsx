'use client';

import { useState, useTransition } from 'react';
import { Puzzle } from 'lucide-react';
import { ExtensionIcon } from '@/components/extension-icon';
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
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
} from '@/components/ui/empty';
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

type Ext = Schemas['PlatformExtension'];
type State = Schemas['ExtensionVersionState'];

const STATES: State[] = ['draft', 'live', 'disabled'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every published extension with its versions, rollout and counts. */
export function ExtensionsAdmin({ extensions }: { extensions: Ext[] }) {
    const t = useT();
    if (extensions.length === 0) {
        return (
            <Empty className="border">
                <EmptyHeader>
                    <EmptyMedia variant="icon">
                        <Puzzle />
                    </EmptyMedia>
                    <EmptyDescription>
                        {t('market.admin.empty')}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }
    return (
        <div className="space-y-6" data-testid="admin-extensions">
            {extensions.map((e) => (
                <ExtensionCard key={e.key} ext={e} />
            ))}
        </div>
    );
}

function ExtensionCard({ ext }: { ext: Ext }) {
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
        <Card data-testid="admin-extension" data-extension-key={ext.key}>
            <CardHeader className="flex flex-row items-start gap-3">
                <ExtensionIcon svg={ext.icon_svg} className="size-11" />
                <div className="min-w-0 flex-1">
                    <CardTitle className="flex flex-wrap items-center gap-2">
                        {ext.name}
                        <code className="text-xs font-normal text-muted-foreground">
                            {ext.key}
                        </code>
                    </CardTitle>
                    <CardDescription className="flex flex-wrap gap-1.5 pt-1">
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
                    </CardDescription>
                </div>
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-[auto_14rem_1fr_auto] md:items-end">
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
                            onValueChange={(v) =>
                                setRollout(v as Ext['rollout'])
                            }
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
                    <Button onClick={save} disabled={pending || !idsValid}>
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
            </CardContent>
        </Card>
    );
}
