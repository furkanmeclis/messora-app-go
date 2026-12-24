'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Coins, Gem } from 'lucide-react';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import {
    PlanFeatureList,
    PlanUsage,
    usePlanName,
} from '@/components/plan-usage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useLocale, useT } from '@/i18n/client';
import { formatCredits } from '@/lib/plan';
import { zonedToUtc } from '@/lib/timezone';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../../admin-table';
import { grantCreditsAction, setTenantPlanAction } from '../../../plan-actions';
import { TenantLimits } from './tenant-limits';

/** A company's plan, own limits, usage, credit lots and manual grants. */
export function TenantPlan({
    tenantId,
    data,
    plans,
}: {
    tenantId: string;
    data: Schemas['PlatformTenantPlan'];
    plans: Schemas['PlatformPlan'][];
}) {
    const t = useT();
    const planName = usePlanName();
    return (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <Card data-testid="tenant-plan">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Gem className="size-4 text-primary" />
                        {t('plans.admin.tenant.title')}
                        <Badge variant="outline" data-testid="tenant-plan-key">
                            {planName(data.overview)}
                        </Badge>
                        {data.overview.overridden && (
                            <Badge variant="outline">
                                {t('plans.overridden')}
                            </Badge>
                        )}
                    </CardTitle>
                    <CardDescription>
                        {t('plans.admin.tenant.description')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-6">
                    <PlanUsage overview={data.overview} />
                    <PlanFeatureList features={data.overview.features} />
                    <Lots lots={data.lots} />
                </CardContent>
            </Card>
            <div className="grid gap-6">
                <AssignPlan tenantId={tenantId} data={data} plans={plans} />
                <TenantLimits tenantId={tenantId} data={data} plans={plans} />
                <GrantCredits tenantId={tenantId} />
            </div>
        </div>
    );
}

function AssignPlan({
    tenantId,
    data,
    plans,
}: {
    tenantId: string;
    data: Schemas['PlatformTenantPlan'];
    plans: Schemas['PlatformPlan'][];
}) {
    const t = useT();
    const router = useRouter();
    const planName = usePlanName();
    const [plan, setPlan] = useState(data.plan_key ?? '');
    const [pending, start] = useTransition();
    const ask = useConfirm();
    const name = (key: string | null | undefined) => {
        const p = plans.find((x) => x.key === key);
        return p ? planName(p) : '—';
    };
    const save = async () => {
        const ok = await ask({
            title: t('plans.admin.tenant.assignTitle', {
                from: name(data.plan_key),
                to: name(plan),
            }),
            description: t('plans.admin.tenant.assignText'),
            confirmLabel: t('plans.admin.tenant.assign'),
        });
        if (!ok) return;
        start(async () => {
            if (
                notify(
                    await setTenantPlanAction(tenantId, {
                        plan_key: plan,
                        overrides: data.overrides,
                    }),
                )
            )
                router.refresh();
        });
    };
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('plans.admin.tenant.plan')}</CardTitle>
                <CardDescription>
                    {t('plans.admin.tenant.downgradeHint')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void save();
                    }}
                >
                    <Select value={plan} onValueChange={setPlan}>
                        <SelectTrigger
                            aria-label={t('plans.admin.tenant.plan')}
                            data-testid="tenant-plan-select"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {plans
                                .filter(
                                    (p) => p.active || p.key === data.plan_key,
                                )
                                .map((p) => (
                                    <SelectItem
                                        key={p.key}
                                        value={p.key}
                                        data-plan={p.key}
                                    >
                                        {planName(p)}
                                    </SelectItem>
                                ))}
                        </SelectContent>
                    </Select>
                    <Button
                        type="submit"
                        disabled={pending || !plan || plan === data.plan_key}
                        data-testid="tenant-plan-save"
                    >
                        {t('plans.admin.tenant.assign')}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}

function GrantCredits({ tenantId }: { tenantId: string }) {
    const t = useT();
    const router = useRouter();
    const [credits, setCredits] = useState<number | null>(1000);
    const { timeZone } = useDisplayPrefs();
    const [expires, setExpires] = useState('');
    const [note, setNote] = useState('');
    const [pending, start] = useTransition();
    const submit = () =>
        start(async () => {
            const r = await grantCreditsAction(tenantId, {
                credits: credits ?? 0,
                note: note.trim(),
                expires_at:
                    zonedToUtc(expires, timeZone)?.toISOString() ?? null,
            });
            if (notify(r)) {
                setNote('');
                router.refresh();
            }
        });
    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Coins className="size-4 text-primary" />
                    {t('plans.admin.tenant.grant')}
                </CardTitle>
                <CardDescription>
                    {t('plans.admin.tenant.grantHint')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <div className="grid gap-2">
                        <Label htmlFor="grant-credits">
                            {t('plans.admin.tenant.credits')}
                        </Label>
                        <NumberField
                            id="grant-credits"
                            aria-label={t('plans.admin.tenant.credits')}
                            value={credits}
                            min={1}
                            max={100000000}
                            onValueChange={setCredits}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="grant-expires">
                            {t('plans.admin.tenant.expiresAt')}
                        </Label>
                        <DateTimePicker
                            id="grant-expires"
                            value={expires}
                            onValueChange={setExpires}
                        />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="grant-note">
                            {t('plans.admin.tenant.grantNote')}
                        </Label>
                        <Input
                            id="grant-note"
                            value={note}
                            minLength={3}
                            maxLength={500}
                            required
                            onChange={(e) => setNote(e.target.value)}
                        />
                    </div>
                    <Button
                        type="submit"
                        variant="outline"
                        disabled={pending || !credits || note.trim().length < 3}
                        data-testid="grant-submit"
                    >
                        {t('plans.admin.tenant.submitGrant')}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}

function Lots({ lots }: { lots: Schemas['AICreditLot'][] }) {
    const t = useT();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    const c = (n: number) => formatCredits(n, locale);
    return (
        <div className="grid gap-2">
            <h3 className="text-sm font-semibold">
                {t('plans.admin.tenant.lots')}
            </h3>
            {lots.length === 0 ? (
                <EmptyState title={t('plans.admin.tenant.lotsEmpty')} />
            ) : (
                <div className="overflow-x-auto rounded-lg border">
                    <Table data-testid="credit-lots">
                        <TableHeader>
                            <TableRow>
                                <TableHead />
                                <TableHead className="text-right">
                                    {t('plans.admin.tenant.granted')}
                                </TableHead>
                                <TableHead className="text-right">
                                    {t('plans.admin.tenant.used')}
                                </TableHead>
                                <TableHead className="text-right">
                                    {t('plans.admin.tenant.remaining')}
                                </TableHead>
                                <TableHead>
                                    {t('plans.admin.tenant.expires')}
                                </TableHead>
                                <TableHead>
                                    {t('plans.admin.tenant.note')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {lots.map((l) => (
                                <TableRow key={l.id}>
                                    <TableCell>
                                        <Badge variant="outline">
                                            {t(
                                                `plans.admin.tenant.source.${l.source}`,
                                            )}
                                        </Badge>
                                        {l.period_start && (
                                            <div className="mt-1 text-xs text-muted-foreground">
                                                {l.period_start.slice(0, 7)}
                                            </div>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {c(l.granted)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {c(l.used)}
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">
                                        {c(l.remaining)}
                                    </TableCell>
                                    <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                                        {l.expires_at
                                            ? fmt(l.expires_at)
                                            : t('plans.admin.tenant.never')}
                                    </TableCell>
                                    <TableCell
                                        className="max-w-56 truncate text-sm"
                                        title={l.note}
                                    >
                                        {l.note}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
        </div>
    );
}
