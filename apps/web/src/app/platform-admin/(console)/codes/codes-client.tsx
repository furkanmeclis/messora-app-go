'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Plus } from 'lucide-react';
import {
    ClientDataTable,
    type ClientColumn,
} from '@/components/client-data-table';
import { useMoney } from '@/components/billing';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { useCodeSummary } from '@/components/promo-codes';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DateTimePicker } from '@/components/ui/date-picker';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    createBatchAction,
    createCodeAction,
    releaseRedemptionAction,
    setBatchActiveAction,
    updateCodeAction,
} from '../../code-actions';

type Code = Schemas['PromoCode'];
type Batch = Schemas['PromoBatch'];
type Redemption = Schemas['PromoRedemption'];
type Kind = Schemas['PromoCodeKind'];
type Duration = Schemas['PromoDuration'];
type Cycle = Schemas['BillingCycle'];
type PlanRef = { key: string; name_tr: string; name_en: string };

const KINDS: Kind[] = [
    'percent',
    'fixed',
    'ai_credits',
    'message_balance',
    'trial_days',
    'feature',
];
const DURATIONS: Duration[] = ['once', 'repeating', 'forever'];

const STATE_TONE: Record<Code['state'], string> = {
    active: 'border-success/40 bg-success/10 text-success',
    inactive: 'text-muted-foreground',
    scheduled: 'border-primary/40 bg-primary/10 text-primary',
    expired: 'text-muted-foreground',
    exhausted: 'border-warning/50 bg-warning/10 text-warning',
};

/** "2026-12-01T10:30" in the browser's zone ↔ an ISO instant. */
function toLocalInput(iso: string | null | undefined) {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string): string | null {
    if (!v) return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** The editable rules of a code (or of every code of a batch). */
type RulesForm = {
    kind: Kind;
    percent: string;
    amount: string;
    credits: string;
    days: string;
    feature: string;
    duration: Duration;
    periods: string;
    planKeys: string[];
    cycles: Cycle[];
    startsAt: string;
    endsAt: string;
    max: string;
    perCompany: string;
    firstPurchase: boolean;
    minAmount: string;
    note: string;
};

const EMPTY_RULES: RulesForm = {
    kind: 'percent',
    percent: '',
    amount: '',
    credits: '',
    days: '',
    feature: '',
    duration: 'once',
    periods: '',
    planKeys: [],
    cycles: [],
    startsAt: '',
    endsAt: '',
    max: '',
    perCompany: '1',
    firstPurchase: false,
    minAmount: '',
    note: '',
};

function rulesOf(f: RulesForm): Schemas['PromoRules'] {
    const discount = f.kind === 'percent' || f.kind === 'fixed';
    const num = (v: string) => (v.trim() ? Number(v) : undefined);
    return {
        kind: f.kind,
        ...(f.kind === 'percent' ? { percent: f.percent.trim() } : {}),
        ...(f.kind === 'fixed' || f.kind === 'message_balance'
            ? { amount: f.amount.trim() }
            : {}),
        ...(f.kind === 'ai_credits' ? { credits: num(f.credits) } : {}),
        ...(f.kind === 'trial_days' || f.kind === 'feature'
            ? { days: num(f.days) }
            : {}),
        ...(f.kind === 'feature' ? { feature: f.feature } : {}),
        ...(discount
            ? {
                  duration: f.duration,
                  ...(f.duration === 'repeating'
                      ? { duration_periods: num(f.periods) }
                      : {}),
                  plan_keys: f.planKeys,
                  cycles: f.cycles,
                  min_amount: f.minAmount.trim() || null,
              }
            : {}),
        starts_at: fromLocalInput(f.startsAt),
        ends_at: fromLocalInput(f.endsAt),
        max_redemptions: f.max.trim() ? Number(f.max) : null,
        per_company_limit: num(f.perCompany) ?? 1,
        first_purchase_only: f.firstPurchase,
        note: f.note.trim(),
    };
}

function Field({
    id,
    label,
    hint,
    children,
    className,
}: {
    id?: string;
    label: string;
    hint?: string;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('grid gap-1.5', className)}>
            <Label htmlFor={id}>{label}</Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

/** The rule fields: value by kind, plans and cycles, window and limits. */
function RulesFields({
    f,
    set,
    plans,
    features,
    valueLocked,
}: {
    f: RulesForm;
    set: (p: Partial<RulesForm>) => void;
    plans: PlanRef[];
    features: string[];
    valueLocked?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const discount = f.kind === 'percent' || f.kind === 'fixed';
    const featureName = (k: string) => {
        const n = t(`plans.features.${k}.name` as MessageKey);
        return n.startsWith('plans.') ? k : n;
    };
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('codes.admin.form.kind')} className="sm:col-span-2">
                <Select
                    value={f.kind}
                    onValueChange={(v) => set({ kind: v as Kind })}
                    disabled={valueLocked}
                >
                    <SelectTrigger data-testid="code-kind">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {KINDS.map((k) => (
                            <SelectItem key={k} value={k}>
                                {t(`codes.kind.${k}`)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </Field>
            {f.kind === 'percent' && (
                <Field id="code-percent" label={t('codes.admin.form.percent')}>
                    <Input
                        id="code-percent"
                        value={f.percent}
                        inputMode="decimal"
                        disabled={valueLocked}
                        onChange={(e) => set({ percent: e.target.value })}
                    />
                </Field>
            )}
            {(f.kind === 'fixed' || f.kind === 'message_balance') && (
                <Field id="code-amount" label={t('codes.admin.form.amount')}>
                    <Input
                        id="code-amount"
                        value={f.amount}
                        inputMode="decimal"
                        disabled={valueLocked}
                        onChange={(e) => set({ amount: e.target.value })}
                    />
                </Field>
            )}
            {f.kind === 'ai_credits' && (
                <Field id="code-credits" label={t('codes.admin.form.credits')}>
                    <Input
                        id="code-credits"
                        value={f.credits}
                        inputMode="numeric"
                        disabled={valueLocked}
                        onChange={(e) => set({ credits: e.target.value })}
                    />
                </Field>
            )}
            {f.kind === 'feature' && (
                <Field label={t('codes.admin.form.feature')}>
                    <Select
                        value={f.feature}
                        onValueChange={(v) => set({ feature: v })}
                        disabled={valueLocked}
                    >
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {features.map((k) => (
                                <SelectItem key={k} value={k}>
                                    {featureName(k)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>
            )}
            {(f.kind === 'trial_days' || f.kind === 'feature') && (
                <Field id="code-days" label={t('codes.admin.form.days')}>
                    <Input
                        id="code-days"
                        value={f.days}
                        inputMode="numeric"
                        disabled={valueLocked}
                        onChange={(e) => set({ days: e.target.value })}
                    />
                </Field>
            )}
            {discount && (
                <>
                    <Field label={t('codes.admin.form.duration')}>
                        <Select
                            value={f.duration}
                            onValueChange={(v) =>
                                set({ duration: v as Duration })
                            }
                            disabled={valueLocked}
                        >
                            <SelectTrigger data-testid="code-duration">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {DURATIONS.map((d) => (
                                    <SelectItem key={d} value={d}>
                                        {t(`codes.duration.${d}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                    {f.duration === 'repeating' && (
                        <Field
                            id="code-periods"
                            label={t('codes.admin.form.periods')}
                        >
                            <Input
                                id="code-periods"
                                value={f.periods}
                                inputMode="numeric"
                                disabled={valueLocked}
                                onChange={(e) =>
                                    set({ periods: e.target.value })
                                }
                            />
                        </Field>
                    )}
                    <Field
                        label={t('codes.admin.form.plans')}
                        hint={t('codes.admin.form.plansHint')}
                        className="sm:col-span-2"
                    >
                        <div className="flex flex-wrap gap-3">
                            {plans.map((p) => (
                                <label
                                    key={p.key}
                                    className="flex items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={f.planKeys.includes(p.key)}
                                        onCheckedChange={(v) =>
                                            set({
                                                planKeys: v
                                                    ? [...f.planKeys, p.key]
                                                    : f.planKeys.filter(
                                                          (k) => k !== p.key,
                                                      ),
                                            })
                                        }
                                    />
                                    {locale === 'tr' ? p.name_tr : p.name_en}
                                </label>
                            ))}
                        </div>
                    </Field>
                    <Field label={t('codes.admin.form.cycles')}>
                        <div className="flex gap-3">
                            {(['monthly', 'yearly'] as Cycle[]).map((c) => (
                                <label
                                    key={c}
                                    className="flex items-center gap-2 text-sm"
                                >
                                    <Checkbox
                                        checked={f.cycles.includes(c)}
                                        onCheckedChange={(v) =>
                                            set({
                                                cycles: v
                                                    ? [...f.cycles, c]
                                                    : f.cycles.filter(
                                                          (x) => x !== c,
                                                      ),
                                            })
                                        }
                                    />
                                    {t(`codes.admin.form.${c}`)}
                                </label>
                            ))}
                        </div>
                    </Field>
                    <Field
                        id="code-min"
                        label={t('codes.admin.form.minAmount')}
                    >
                        <Input
                            id="code-min"
                            value={f.minAmount}
                            inputMode="decimal"
                            onChange={(e) => set({ minAmount: e.target.value })}
                        />
                    </Field>
                </>
            )}
            <Field id="code-starts" label={t('codes.admin.form.startsAt')}>
                <DateTimePicker
                    id="code-starts"
                    value={f.startsAt}
                    onValueChange={(v) => set({ startsAt: v })}
                />
            </Field>
            <Field id="code-ends" label={t('codes.admin.form.endsAt')}>
                <DateTimePicker
                    id="code-ends"
                    value={f.endsAt}
                    onValueChange={(v) => set({ endsAt: v })}
                />
            </Field>
            <Field
                id="code-max"
                label={t('codes.admin.form.maxRedemptions')}
                hint={t('codes.admin.form.maxHint')}
            >
                <Input
                    id="code-max"
                    value={f.max}
                    inputMode="numeric"
                    onChange={(e) => set({ max: e.target.value })}
                />
            </Field>
            <Field id="code-per" label={t('codes.admin.form.perCompany')}>
                <Input
                    id="code-per"
                    value={f.perCompany}
                    inputMode="numeric"
                    onChange={(e) => set({ perCompany: e.target.value })}
                />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <Checkbox
                    checked={f.firstPurchase}
                    onCheckedChange={(v) => set({ firstPurchase: v === true })}
                />
                {t('codes.admin.form.firstPurchase')}
            </label>
            <Field
                id="code-note"
                label={t('codes.admin.form.note')}
                className="sm:col-span-2"
            >
                <Input
                    id="code-note"
                    value={f.note}
                    onChange={(e) => set({ note: e.target.value })}
                />
            </Field>
        </div>
    );
}

function formOf(c: Code): RulesForm {
    return {
        kind: c.kind,
        percent: c.percent ?? '',
        amount: c.amount ?? '',
        credits: c.credits ? String(c.credits) : '',
        days: c.days ? String(c.days) : '',
        feature: c.feature ?? '',
        duration: c.duration ?? 'once',
        periods: c.duration_periods ? String(c.duration_periods) : '',
        planKeys: c.plan_keys,
        cycles: c.cycles,
        startsAt: toLocalInput(c.starts_at),
        endsAt: toLocalInput(c.ends_at),
        max: c.max_redemptions ? String(c.max_redemptions) : '',
        perCompany: String(c.per_company_limit),
        firstPurchase: c.first_purchase_only,
        minAmount: c.min_amount ?? '',
        note: c.note,
    };
}

/** Create a code or edit one's rules. */
function CodeDialog({
    code,
    open,
    onClose,
    plans,
    features,
}: {
    code: Code | null;
    open: boolean;
    onClose: () => void;
    plans: PlanRef[];
    features: string[];
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [name, setName] = useState(code?.code ?? '');
    const [active, setActive] = useState(code?.active ?? true);
    const [f, setF] = useState<RulesForm>(code ? formOf(code) : EMPTY_RULES);
    const set = (p: Partial<RulesForm>) => setF((cur) => ({ ...cur, ...p }));
    const save = () =>
        start(async () => {
            const rules = rulesOf(f);
            const r = code
                ? await updateCodeAction(code.id, {
                      active,
                      plan_keys: f.planKeys,
                      cycles: f.cycles,
                      starts_at: rules.starts_at ?? null,
                      ends_at: rules.ends_at ?? null,
                      max_redemptions: rules.max_redemptions ?? null,
                      per_company_limit: rules.per_company_limit ?? 1,
                      first_purchase_only: f.firstPurchase,
                      min_amount: f.minAmount.trim() || null,
                      note: f.note.trim(),
                  })
                : await createCodeAction({ code: name.trim(), rules });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>
                        {code ? code.code : t('codes.admin.newCode')}
                    </DialogTitle>
                    {code && (
                        <DialogDescription>
                            {t('codes.admin.form.immutable')}
                        </DialogDescription>
                    )}
                </DialogHeader>
                <div className="grid gap-4">
                    {!code && (
                        <Field
                            id="code-name"
                            label={t('codes.admin.form.code')}
                            hint={t('codes.admin.form.codeHint')}
                        >
                            <Input
                                id="code-name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                lang="en"
                                className="font-mono uppercase"
                                autoComplete="off"
                                data-testid="code-name"
                            />
                        </Field>
                    )}
                    {code && (
                        <label className="flex items-center gap-2 text-sm">
                            <Switch
                                checked={active}
                                onCheckedChange={setActive}
                            />
                            {t('codes.admin.form.active')}
                        </label>
                    )}
                    <RulesFields
                        f={f}
                        set={set}
                        plans={plans}
                        features={features}
                        valueLocked={!!code}
                    />
                </div>
                <DialogFooter>
                    <Button
                        onClick={save}
                        disabled={pending || (!code && name.trim().length < 3)}
                        data-testid="code-save"
                    >
                        {code
                            ? t('codes.admin.form.save')
                            : t('codes.admin.form.create')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/** Generate a batch of codes with the same rules. */
function BatchDialog({
    open,
    onClose,
    plans,
    features,
}: {
    open: boolean;
    onClose: () => void;
    plans: PlanRef[];
    features: string[];
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [name, setName] = useState('');
    const [prefix, setPrefix] = useState('');
    const [count, setCount] = useState('100');
    const [f, setF] = useState<RulesForm>({ ...EMPTY_RULES, max: '1' });
    const set = (p: Partial<RulesForm>) => setF((cur) => ({ ...cur, ...p }));
    const save = () =>
        start(async () => {
            const r = await createBatchAction({
                name: name.trim(),
                prefix: prefix.trim(),
                count: Number(count),
                rules: rulesOf(f),
            });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{t('codes.admin.newBatch')}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <Field
                            id="batch-name"
                            label={t('codes.admin.form.batchName')}
                        >
                            <Input
                                id="batch-name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </Field>
                        <Field
                            id="batch-prefix"
                            label={t('codes.admin.form.prefix')}
                            hint={t('codes.admin.form.prefixHint')}
                        >
                            <Input
                                id="batch-prefix"
                                value={prefix}
                                lang="en"
                                className="font-mono uppercase"
                                onChange={(e) => setPrefix(e.target.value)}
                            />
                        </Field>
                        <Field
                            id="batch-count"
                            label={t('codes.admin.form.count')}
                        >
                            <Input
                                id="batch-count"
                                value={count}
                                inputMode="numeric"
                                onChange={(e) => setCount(e.target.value)}
                            />
                        </Field>
                    </div>
                    <RulesFields
                        f={f}
                        set={set}
                        plans={plans}
                        features={features}
                    />
                </div>
                <DialogFooter>
                    <Button
                        onClick={save}
                        disabled={
                            pending ||
                            name.trim().length < 2 ||
                            prefix.trim().length < 2
                        }
                    >
                        {t('codes.admin.form.generate')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-xl border bg-card px-4 py-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-lg font-semibold">{value}</div>
        </div>
    );
}

/** The codes page: totals, codes, batches and redemptions. */
export function CodesClient({
    stats,
    codes,
    batches,
    redemptions,
    plans,
    features,
}: {
    stats: Schemas['PromoStats'];
    codes: Code[];
    batches: Batch[];
    redemptions: Redemption[];
    plans: PlanRef[];
    features: string[];
}) {
    const t = useT();
    const money = useMoney();
    const fmt = useFormatDateTime();
    const fmtDate = useFormatDate();
    const summary = useCodeSummary();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [editing, setEditing] = useState<Code | null>(null);
    const [creating, setCreating] = useState(false);
    const [batching, setBatching] = useState(false);
    const [release, setRelease] = useState<Redemption | null>(null);
    const [reason, setReason] = useState('');

    const rules = (c: Code) => {
        const out: string[] = [];
        if (c.kind === 'percent' || c.kind === 'fixed') {
            out.push(
                c.plan_keys.length
                    ? c.plan_keys.join(', ')
                    : t('codes.admin.rules.allPlans'),
            );
            const [only] = c.cycles;
            out.push(
                c.cycles.length === 1 && only
                    ? t(`codes.admin.form.${only}`)
                    : t('codes.admin.rules.bothCycles'),
            );
            if (c.min_amount)
                out.push(
                    t('codes.admin.rules.min', {
                        amount: money(c.min_amount, 'USD'),
                    }),
                );
        }
        if (c.first_purchase_only)
            out.push(t('codes.admin.rules.firstPurchase'));
        out.push(
            t('codes.admin.rules.perCompany', {
                n: String(c.per_company_limit),
            }),
        );
        if (c.starts_at)
            out.push(
                t('codes.admin.rules.from', { date: fmtDate(c.starts_at) }),
            );
        if (c.ends_at)
            out.push(
                t('codes.admin.rules.until', { date: fmtDate(c.ends_at) }),
            );
        return out.join(' · ');
    };

    const codeColumns: ClientColumn<Code>[] = [
        {
            id: 'code',
            header: t('codes.admin.columns.code'),
            cell: (c) => (
                <div className="grid">
                    <span className="font-mono font-medium">{c.code}</span>
                    {c.batch && (
                        <span className="text-xs text-muted-foreground">
                            {c.batch.name}
                        </span>
                    )}
                </div>
            ),
            sortValue: (c) => c.code,
        },
        {
            id: 'value',
            header: t('codes.admin.columns.value'),
            cell: (c) => summary(c),
        },
        {
            id: 'rules',
            header: t('codes.admin.columns.rules'),
            cell: (c) => (
                <span className="text-xs text-muted-foreground">
                    {rules(c)}
                </span>
            ),
        },
        {
            id: 'used',
            header: t('codes.admin.columns.used'),
            cell: (c) =>
                c.max_redemptions
                    ? `${c.redemption_count} / ${c.max_redemptions}`
                    : String(c.redemption_count),
            sortValue: (c) => c.redemption_count,
        },
        {
            id: 'discount',
            header: t('codes.admin.columns.discount'),
            cell: (c) =>
                Number(c.discount_total) > 0
                    ? money(c.discount_total, 'USD')
                    : '—',
            sortValue: (c) => Number(c.discount_total),
        },
        {
            id: 'state',
            header: t('codes.admin.columns.state'),
            cell: (c) => (
                <Badge
                    variant="outline"
                    className={cn(STATE_TONE[c.state])}
                    data-state={c.state}
                >
                    {t(`codes.state.${c.state}`)}
                </Badge>
            ),
            sortValue: (c) => c.state,
        },
        {
            id: 'created',
            header: t('codes.admin.columns.date'),
            cell: (c) => fmtDate(c.created_at),
            sortValue: (c) => c.created_at,
        },
    ];

    const batchColumns: ClientColumn<Batch>[] = [
        {
            id: 'name',
            header: t('codes.admin.columns.name'),
            cell: (b) => b.name,
            sortValue: (b) => b.name,
        },
        {
            id: 'prefix',
            header: t('codes.admin.columns.prefix'),
            cell: (b) => <span className="font-mono">{b.prefix}</span>,
        },
        {
            id: 'codes',
            header: t('codes.admin.columns.codes'),
            cell: (b) => String(b.codes),
            sortValue: (b) => b.codes,
        },
        {
            id: 'used',
            header: t('codes.admin.columns.used'),
            cell: (b) => String(b.redemptions),
            sortValue: (b) => b.redemptions,
        },
        {
            id: 'active',
            header: t('codes.admin.columns.active'),
            cell: (b) => (
                <Switch
                    checked={b.active}
                    disabled={pending}
                    aria-label={t('codes.admin.columns.active')}
                    onCheckedChange={(v) =>
                        start(async () => {
                            if (notify(await setBatchActiveAction(b.id, v)))
                                router.refresh();
                        })
                    }
                />
            ),
        },
        {
            id: 'created',
            header: t('codes.admin.columns.date'),
            cell: (b) => fmtDate(b.created_at),
            sortValue: (b) => b.created_at,
        },
    ];

    const redemptionColumns: ClientColumn<Redemption>[] = [
        {
            id: 'created',
            header: t('codes.admin.columns.date'),
            cell: (r) => fmt(r.created_at),
            sortValue: (r) => r.created_at,
        },
        {
            id: 'company',
            header: t('codes.admin.columns.company'),
            cell: (r) => (
                <div className="grid">
                    <span>{r.tenant?.name ?? '—'}</span>
                    {r.redeemed_by_email && (
                        <span className="text-xs text-muted-foreground">
                            {r.redeemed_by_email}
                        </span>
                    )}
                </div>
            ),
            sortValue: (r) => r.tenant?.name ?? '',
        },
        {
            id: 'code',
            header: t('codes.admin.columns.code'),
            cell: (r) => (
                <div className="grid">
                    <span className="font-mono">{r.code}</span>
                    <span className="text-xs text-muted-foreground">
                        {summary(r)}
                    </span>
                </div>
            ),
            sortValue: (r) => r.code,
        },
        {
            id: 'status',
            header: t('codes.admin.columns.status'),
            cell: (r) => (
                <Badge variant="outline" data-status={r.status}>
                    {t(`codes.status.${r.status}`)}
                </Badge>
            ),
            sortValue: (r) => r.status,
        },
        {
            id: 'discount',
            header: t('codes.admin.columns.discount'),
            cell: (r) =>
                Number(r.discount_total) > 0
                    ? money(r.discount_total, 'USD')
                    : '—',
            sortValue: (r) => Number(r.discount_total),
        },
        {
            id: 'proforma',
            header: t('codes.admin.columns.proforma'),
            cell: (r) => r.proforma_number ?? '—',
        },
    ];

    return (
        <div className="grid gap-6">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
                <Stat
                    label={t('codes.admin.stats.redemptions')}
                    value={String(stats.redemptions)}
                />
                <Stat
                    label={t('codes.admin.stats.discount')}
                    value={money(stats.discount_total, 'USD')}
                />
                <Stat
                    label={t('codes.admin.stats.live')}
                    value={String(stats.live_discounts)}
                />
                <Stat
                    label={t('codes.admin.stats.credits')}
                    value={String(stats.credits_total)}
                />
                <Stat
                    label={t('codes.admin.stats.balance')}
                    value={money(stats.balance_total, 'USD')}
                />
                <Stat
                    label={t('codes.admin.stats.trials')}
                    value={String(stats.trial_extensions)}
                />
                <Stat
                    label={t('codes.admin.stats.features')}
                    value={String(stats.feature_unlocks)}
                />
            </div>
            <Tabs defaultValue="codes">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <TabsList>
                        <TabsTrigger value="codes">
                            {t('codes.admin.tabs.codes')}
                        </TabsTrigger>
                        <TabsTrigger value="batches">
                            {t('codes.admin.tabs.batches')}
                        </TabsTrigger>
                        <TabsTrigger value="redemptions">
                            {t('codes.admin.tabs.redemptions')}
                        </TabsTrigger>
                    </TabsList>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" asChild>
                            <a href="/bff/codes/export" download>
                                <Download />
                                {t('codes.admin.exportCsv')}
                            </a>
                        </Button>
                        <Button
                            variant="outline"
                            onClick={() => setBatching(true)}
                            data-testid="new-batch"
                        >
                            <Plus />
                            {t('codes.admin.newBatch')}
                        </Button>
                        <Button
                            onClick={() => setCreating(true)}
                            data-testid="new-code"
                        >
                            <Plus />
                            {t('codes.admin.newCode')}
                        </Button>
                    </div>
                </div>
                <TabsContent value="codes">
                    <ClientDataTable
                        rows={codes}
                        columns={codeColumns}
                        rowId={(c) => c.id}
                        storageKey="admin-promo-codes"
                        initialSort="-created"
                        searchText={(c) =>
                            `${c.code} ${c.note} ${c.batch?.name ?? ''}`
                        }
                        rowTestId="promo-code"
                        empty={t('codes.admin.none')}
                        rowActions={(c) => (
                            <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => setEditing(c)}
                                data-testid="edit-code"
                            >
                                {t('codes.admin.edit')}
                            </Button>
                        )}
                    />
                </TabsContent>
                <TabsContent value="batches">
                    <ClientDataTable
                        rows={batches}
                        columns={batchColumns}
                        rowId={(b) => b.id}
                        storageKey="admin-promo-batches"
                        initialSort="-created"
                        searchText={(b) => `${b.name} ${b.prefix}`}
                        rowTestId="promo-batch"
                        empty={t('codes.admin.none')}
                        rowActions={(b) => (
                            <Button size="xs" variant="ghost" asChild>
                                <a
                                    href={`/bff/codes/export?batch_id=${b.id}`}
                                    download
                                >
                                    <Download />
                                    CSV
                                </a>
                            </Button>
                        )}
                    />
                </TabsContent>
                <TabsContent value="redemptions">
                    <ClientDataTable
                        rows={redemptions}
                        columns={redemptionColumns}
                        rowId={(r) => r.id}
                        storageKey="admin-promo-redemptions"
                        initialSort="-created"
                        searchText={(r) =>
                            `${r.code} ${r.tenant?.name ?? ''} ${r.redeemed_by_email ?? ''}`
                        }
                        rowTestId="promo-redemption"
                        empty={t('codes.admin.none')}
                        rowActions={(r) =>
                            r.status !== 'released' && (
                                <Button
                                    size="xs"
                                    variant="outline"
                                    onClick={() => {
                                        setReason('');
                                        setRelease(r);
                                    }}
                                >
                                    {t('codes.admin.release')}
                                </Button>
                            )
                        }
                    />
                </TabsContent>
            </Tabs>
            {creating && (
                <CodeDialog
                    code={null}
                    open
                    onClose={() => setCreating(false)}
                    plans={plans}
                    features={features}
                />
            )}
            {editing && (
                <CodeDialog
                    key={editing.id}
                    code={editing}
                    open
                    onClose={() => setEditing(null)}
                    plans={plans}
                    features={features}
                />
            )}
            {batching && (
                <BatchDialog
                    open
                    onClose={() => setBatching(false)}
                    plans={plans}
                    features={features}
                />
            )}
            <Dialog
                open={release !== null}
                onOpenChange={(o) => !o && setRelease(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('codes.admin.releaseTitle')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('codes.admin.releaseBody')}
                        </DialogDescription>
                    </DialogHeader>
                    <Field id="release-reason" label={t('codes.admin.reason')}>
                        <Input
                            id="release-reason"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </Field>
                    <DialogFooter>
                        <Button
                            disabled={pending || reason.trim().length < 3}
                            onClick={() =>
                                start(async () => {
                                    if (!release) return;
                                    if (
                                        notify(
                                            await releaseRedemptionAction(
                                                release.id,
                                                reason.trim(),
                                            ),
                                        )
                                    ) {
                                        setRelease(null);
                                        router.refresh();
                                    }
                                })
                            }
                        >
                            {t('codes.admin.release')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
