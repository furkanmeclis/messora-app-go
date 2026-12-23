'use client';

import { useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import { useFormatDateTime } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import {
    setExtensionStateAction,
    updateExtensionAction,
} from '../../../extension-actions';
import {
    priceBody,
    priceDraftOf,
    validatePrice,
    type PriceDraft,
    type PriceModel,
} from '../extension-price';

type Ext = Schemas['PlatformExtension'];
type State = Schemas['ExtensionVersionState'];

const STATES: State[] = ['draft', 'live', 'disabled'];
const MODELS: PriceModel[] = ['free', 'subscription', 'one_time'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Section({
    title,
    children,
    ...rest
}: { title: string } & Omit<React.ComponentProps<'section'>, 'title'>) {
    return (
        <section
            className="grid min-w-0 gap-4 rounded-2xl border bg-card p-5 shadow-xs"
            {...rest}
        >
            <h2 className="font-semibold">{title}</h2>
            {children}
        </section>
    );
}

/** One extension: its price, who sees it and its versions. */
export function ExtensionDetail({ ext }: { ext: Ext }) {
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
            className="grid min-w-0 gap-6"
            data-testid="admin-extension"
            data-extension-key={ext.key}
        >
            <Section title={t('market.admin.versions')}>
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
            </Section>
            <PriceForm ext={ext} />
            <Section title={t('market.admin.visibility')}>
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
                {rollout === 'workspaces' && (
                    <div className="space-y-1.5">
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
                    </div>
                )}
                <Button
                    onClick={save}
                    disabled={pending || !idsValid}
                    className="justify-self-start"
                >
                    {pending && <Spinner />}
                    {t('market.admin.save')}
                </Button>
            </Section>
        </div>
    );
}

/** The extension's price model, USD prices and trial length. */
function PriceForm({ ext }: { ext: Ext }) {
    const t = useT();
    const [pending, start] = useTransition();
    const [d, setD] = useState<PriceDraft>(() =>
        priceDraftOf(ext.pricing, ext.trial_days),
    );
    const [tried, setTried] = useState(false);
    const errors = validatePrice(d);
    const shown = tried ? errors : {};
    const set = (p: Partial<PriceDraft>) => setD((x) => ({ ...x, ...p }));
    const save = () => {
        setTried(true);
        if (Object.keys(errors).length > 0) return;
        start(async () => {
            notify(await updateExtensionAction(ext.key, priceBody(d)));
        });
    };
    const field = (
        k: 'month' | 'year' | 'once' | 'trialDays',
        label: string,
        hint?: string,
    ) => (
        <div className="space-y-1.5">
            <Label htmlFor={`price-${k}-${ext.key}`}>{label}</Label>
            <Input
                id={`price-${k}-${ext.key}`}
                value={d[k]}
                inputMode={k === 'trialDays' ? 'numeric' : 'decimal'}
                aria-invalid={!!shown[k]}
                data-testid={`extension-price-${k}`}
                onChange={(e) => set({ [k]: e.target.value })}
            />
            {shown[k] ? (
                <p className="text-xs text-destructive">
                    {t(`market.admin.price.${shown[k]}`)}
                </p>
            ) : (
                hint && <p className="text-xs text-muted-foreground">{hint}</p>
            )}
        </div>
    );
    return (
        <Section
            title={t('market.admin.price.title')}
            data-testid="extension-price-form"
        >
            <div className="space-y-1.5">
                <Label>{t('market.admin.price.model')}</Label>
                <Select
                    value={d.model}
                    onValueChange={(v) => set({ model: v as PriceModel })}
                >
                    <SelectTrigger data-testid="extension-price-model">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {MODELS.map((m) => (
                            <SelectItem key={m} value={m}>
                                {t(`market.admin.price.models.${m}`)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {d.model === 'subscription' && (
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('month', t('market.admin.price.month'))}
                    {field(
                        'year',
                        t('market.admin.price.year'),
                        t('market.admin.price.yearHint'),
                    )}
                </div>
            )}
            {d.model === 'one_time' &&
                field('once', t('market.admin.price.once'))}
            {d.model !== 'free' &&
                field(
                    'trialDays',
                    t('market.admin.price.trialDays'),
                    t('market.admin.price.trialHint'),
                )}
            <Button
                onClick={save}
                disabled={pending}
                className="justify-self-start"
                data-testid="extension-price-save"
            >
                {pending && <Spinner />}
                {t('market.admin.price.save')}
            </Button>
        </Section>
    );
}
