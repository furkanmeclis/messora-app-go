'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Gift, Plus, Power, Trash2, Undo2, X } from 'lucide-react';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import {
    ReferralStatusBadge,
    RewardStatusBadge,
    useRewardSummary,
} from '@/components/referrals';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NumberField } from '@/components/ui/number-field';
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
import {
    REFERRAL_REWARD_KINDS,
    REFERRAL_STATUSES,
    REFERRAL_TABS,
    type ReferralTab,
} from '@/lib/referrals';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    decideReferralAction,
    revokeReferralRewardAction,
    saveReferralSettingsAction,
    setReferralCodeAction,
} from '../../referral-actions';

type Referral = Schemas['PlatformReferral'];
type Reward = Schemas['PlatformReferralReward'];
type Code = Schemas['PlatformReferralCode'];
type Settings = Schemas['ReferralSettings'];

function href(tab: string, extra: Record<string, string> = {}) {
    const q = new URLSearchParams({ tab, ...extra });
    return `/referrals?${q}`;
}

function Chip({
    to,
    active,
    children,
    testId,
}: {
    to: string;
    active: boolean;
    children: React.ReactNode;
    testId?: string;
}) {
    return (
        <Link
            href={to}
            data-testid={testId}
            className={cn(
                'rounded-full border px-3 py-1 text-sm',
                active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
            )}
        >
            {children}
        </Link>
    );
}

export function ReferralsAdmin({
    tab,
    status,
    flagged,
    search,
    stats,
    settings,
    referrals,
    rewards,
    codes,
    features,
}: {
    tab: ReferralTab;
    status: string;
    flagged: boolean;
    search: string;
    stats: Schemas['ReferralStats'];
    settings: Settings;
    referrals: Referral[];
    rewards: Reward[];
    codes: Code[];
    features: string[];
}) {
    const t = useT();
    return (
        <div className="grid gap-6">
            <Stats stats={stats} />
            <nav
                className="flex flex-wrap gap-2"
                aria-label={t('referrals.admin.title')}
            >
                {REFERRAL_TABS.map((x) => (
                    <Chip
                        key={x}
                        to={href(x)}
                        active={tab === x}
                        testId={`referrals-tab-${x}`}
                    >
                        {t(`referrals.admin.tabs.${x}` as MessageKey)}
                        {x === 'review' && stats.review > 0 && (
                            <Badge variant="secondary" className="ml-1.5">
                                {stats.review}
                            </Badge>
                        )}
                    </Chip>
                ))}
            </nav>
            {(tab === 'review' || tab === 'all') && (
                <>
                    {tab === 'all' && (
                        <Filters
                            status={status}
                            flagged={flagged}
                            search={search}
                        />
                    )}
                    <ReferralTable referrals={referrals} />
                </>
            )}
            {tab === 'rewards' && <RewardTable rewards={rewards} />}
            {tab === 'codes' && <CodeTable codes={codes} search={search} />}
            {tab === 'settings' && (
                <SettingsForm settings={settings} features={features} />
            )}
        </div>
    );
}

function Stats({ stats: s }: { stats: Schemas['ReferralStats'] }) {
    const t = useT();
    const items: [MessageKey, number][] = [
        ['referrals.admin.stats.signups', s.signups],
        ['referrals.admin.stats.paying', s.paying],
        ['referrals.admin.stats.qualified', s.qualified],
        ['referrals.admin.stats.review', s.review],
        ['referrals.admin.stats.rewards', s.rewards_granted],
        ['referrals.admin.stats.pending', s.rewards_pending],
        ['referrals.admin.stats.credits', s.credits_granted],
        ['referrals.admin.stats.blocked', s.rejected + s.cancelled + s.revoked],
    ];
    return (
        <dl
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            data-testid="referral-stats"
        >
            {items.map(([k, v]) => (
                <div key={k} className="rounded-lg border bg-card p-3">
                    <dt className="text-xs text-muted-foreground">{t(k)}</dt>
                    <dd className="text-xl font-semibold tabular-nums">{v}</dd>
                </div>
            ))}
        </dl>
    );
}

function Filters({
    status,
    flagged,
    search,
}: {
    status: string;
    flagged: boolean;
    search: string;
}) {
    const t = useT();
    const router = useRouter();
    const [q, setQ] = useState(search);
    const go = (next: { status?: string; flagged?: boolean; q?: string }) => {
        const p: Record<string, string> = {};
        const st = next.status ?? status;
        if (st !== 'all') p.status = st;
        if (next.flagged ?? flagged) p.flagged = '1';
        const s = (next.q ?? q).trim();
        if (s) p.q = s;
        router.push(href('all', p));
    };
    return (
        <div className="flex flex-wrap items-center gap-2">
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    go({ q });
                }}
            >
                <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('referrals.admin.filters.search')}
                    aria-label={t('referrals.admin.filters.search')}
                    className="w-56"
                />
            </form>
            <Select value={status} onValueChange={(v) => go({ status: v })}>
                <SelectTrigger
                    className="w-48"
                    aria-label={t('referrals.admin.filters.status')}
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">
                        {t('referrals.admin.filters.all')}
                    </SelectItem>
                    {REFERRAL_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                            {t(`referrals.statuses.${s}` as MessageKey)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm">
                <Switch
                    checked={flagged}
                    onCheckedChange={(c) => go({ flagged: c })}
                />
                {t('referrals.admin.filters.flagged')}
            </label>
        </div>
    );
}

function EmptyState() {
    const t = useT();
    return (
        <Empty className="rounded-lg border py-12">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <Gift />
                </EmptyMedia>
                <EmptyTitle>{t('referrals.admin.table.empty')}</EmptyTitle>
            </EmptyHeader>
        </Empty>
    );
}

function Company({ c }: { c: Schemas['TenantRef'] }) {
    return (
        <span className="min-w-0">
            <span className="font-medium">{c.name}</span>{' '}
            <span className="font-mono text-xs text-muted-foreground">
                {c.slug}
            </span>
        </span>
    );
}

type Decision = { id: string; mode: 'approve' | 'reject' | 'revoke' };

function ReferralTable({ referrals }: { referrals: Referral[] }) {
    const t = useT();
    const date = useFormatDate();
    const [decision, setDecision] = useState<Decision | null>(null);
    if (referrals.length === 0) return <EmptyState />;
    return (
        <>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>
                            {t('referrals.admin.table.referrer')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.table.referee')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.table.status')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.table.flags')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.table.signedUp')}
                        </TableHead>
                        <TableHead>{t('referrals.admin.table.paid')}</TableHead>
                        <TableHead>{t('referrals.admin.table.ip')}</TableHead>
                        <TableHead className="text-right">
                            {t('referrals.admin.table.actions')}
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {referrals.map((r) => (
                        <TableRow
                            key={r.id}
                            data-testid="admin-referral"
                            data-referee={r.referee.slug}
                        >
                            <TableCell>
                                <Company c={r.referrer} />
                                <div className="font-mono text-xs text-muted-foreground">
                                    {r.code}
                                </div>
                            </TableCell>
                            <TableCell>
                                <Company c={r.referee} />
                            </TableCell>
                            <TableCell>
                                <ReferralStatusBadge status={r.status} />
                                {r.reason && (
                                    <div
                                        className="mt-1 max-w-56 truncate text-xs text-muted-foreground"
                                        title={r.reason}
                                    >
                                        {r.reason}
                                    </div>
                                )}
                            </TableCell>
                            <TableCell>
                                <div className="flex flex-wrap gap-1">
                                    {r.flags.map((f) => (
                                        <Badge
                                            key={f}
                                            variant="outline"
                                            className="border-warning/50 text-warning"
                                        >
                                            {t(
                                                `referrals.admin.flags.${f}` as MessageKey,
                                            )}
                                        </Badge>
                                    ))}
                                </div>
                            </TableCell>
                            <TableCell>{date(r.created_at)}</TableCell>
                            <TableCell>
                                {r.first_paid_at ? date(r.first_paid_at) : '—'}
                                {r.status === 'on_hold' && r.hold_until && (
                                    <div className="text-xs text-muted-foreground">
                                        {t('referrals.admin.table.hold')}:{' '}
                                        {date(r.hold_until)}
                                    </div>
                                )}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                                {r.signup_ip ?? '—'}
                                {r.email_domain && (
                                    <div className="text-muted-foreground">
                                        @{r.email_domain}
                                    </div>
                                )}
                            </TableCell>
                            <TableCell className="text-right">
                                <div className="flex justify-end gap-1">
                                    {r.status === 'review' && (
                                        <Button
                                            size="xs"
                                            onClick={() =>
                                                setDecision({
                                                    id: r.id,
                                                    mode: 'approve',
                                                })
                                            }
                                            data-testid="admin-referral-approve"
                                        >
                                            <Check />
                                            {t(
                                                'referrals.admin.actions.approve',
                                            )}
                                        </Button>
                                    )}
                                    {[
                                        'signed_up',
                                        'on_hold',
                                        'review',
                                    ].includes(r.status) && (
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            onClick={() =>
                                                setDecision({
                                                    id: r.id,
                                                    mode: 'reject',
                                                })
                                            }
                                            data-testid="admin-referral-reject"
                                        >
                                            <X />
                                            {t(
                                                'referrals.admin.actions.reject',
                                            )}
                                        </Button>
                                    )}
                                    {r.status === 'qualified' && (
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            onClick={() =>
                                                setDecision({
                                                    id: r.id,
                                                    mode: 'revoke',
                                                })
                                            }
                                            data-testid="admin-referral-revoke"
                                        >
                                            <Undo2 />
                                            {t(
                                                'referrals.admin.actions.revoke',
                                            )}
                                        </Button>
                                    )}
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            {decision && (
                <ReasonDialog
                    title={t(
                        `referrals.admin.actions.${decision.mode}Title` as MessageKey,
                    )}
                    body={t(
                        `referrals.admin.actions.${decision.mode}Body` as MessageKey,
                    )}
                    optional={decision.mode === 'approve'}
                    destructive={decision.mode !== 'approve'}
                    confirm={t(
                        `referrals.admin.actions.${decision.mode}` as MessageKey,
                    )}
                    onClose={() => setDecision(null)}
                    run={(reason) =>
                        decideReferralAction(decision.id, decision.mode, reason)
                    }
                />
            )}
        </>
    );
}

function ReasonDialog({
    title,
    body,
    confirm,
    optional,
    destructive,
    onClose,
    run,
}: {
    title: string;
    body: string;
    confirm: string;
    optional?: boolean;
    destructive?: boolean;
    onClose: () => void;
    run: (reason: string) => Promise<Parameters<typeof notify>[0]>;
}) {
    const t = useT();
    const router = useRouter();
    const [text, setText] = useState('');
    const [pending, start] = useTransition();
    const valid = optional || text.trim().length >= 3;
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        start(async () => {
                            if (notify(await run(text))) {
                                onClose();
                                router.refresh();
                            }
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription>{body}</DialogDescription>
                    </DialogHeader>
                    <Field>
                        <FieldLabel htmlFor="referral-reason">
                            {optional
                                ? t('referrals.admin.actions.reasonOptional')
                                : t('referrals.admin.actions.reason')}
                        </FieldLabel>
                        <Textarea
                            id="referral-reason"
                            rows={3}
                            maxLength={500}
                            required={!optional}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                    </Field>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={!valid || pending}
                            variant={destructive ? 'destructive' : 'default'}
                            data-testid="admin-referral-confirm"
                        >
                            {pending && <Spinner />}
                            {confirm}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function RewardTable({ rewards }: { rewards: Reward[] }) {
    const t = useT();
    const date = useFormatDate();
    const summary = useRewardSummary();
    const [revoke, setRevoke] = useState<string | null>(null);
    if (rewards.length === 0) return <EmptyState />;
    return (
        <>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>
                            {t('referrals.admin.rewards.company')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.rewards.tier')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.rewards.reward')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.rewards.status')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.rewards.granted')}
                        </TableHead>
                        <TableHead>
                            {t('referrals.admin.rewards.attempts')}
                        </TableHead>
                        <TableHead className="text-right">
                            {t('referrals.admin.table.actions')}
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rewards.map((w) => (
                        <TableRow
                            key={w.id}
                            data-testid="admin-referral-reward"
                        >
                            <TableCell>
                                <Company c={w.tenant} />
                            </TableCell>
                            <TableCell className="tabular-nums">
                                {w.tier}
                            </TableCell>
                            <TableCell>{summary(w.reward)}</TableCell>
                            <TableCell>
                                <RewardStatusBadge status={w.status} />
                                {(w.last_error || w.revoke_reason) && (
                                    <div
                                        className="mt-1 max-w-64 truncate text-xs text-muted-foreground"
                                        title={w.revoke_reason || w.last_error}
                                    >
                                        {w.revoke_reason || w.last_error}
                                    </div>
                                )}
                            </TableCell>
                            <TableCell>
                                {w.granted_at ? date(w.granted_at) : '—'}
                            </TableCell>
                            <TableCell className="tabular-nums">
                                {w.attempts}
                            </TableCell>
                            <TableCell className="text-right">
                                {w.status !== 'revoked' && (
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        onClick={() => setRevoke(w.id)}
                                    >
                                        <Undo2 />
                                        {t('referrals.admin.rewards.revoke')}
                                    </Button>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            {revoke && (
                <ReasonDialog
                    title={t('referrals.admin.rewards.revokeTitle')}
                    body={t('referrals.admin.rewards.revokeBody')}
                    confirm={t('referrals.admin.rewards.revoke')}
                    destructive
                    onClose={() => setRevoke(null)}
                    run={(reason) => revokeReferralRewardAction(revoke, reason)}
                />
            )}
        </>
    );
}

function CodeTable({ codes, search }: { codes: Code[]; search: string }) {
    const t = useT();
    const router = useRouter();
    const date = useFormatDate();
    const [q, setQ] = useState(search);
    const [off, setOff] = useState<string | null>(null);
    const [pending, start] = useTransition();
    return (
        <div className="grid gap-3">
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    router.push(href('codes', q.trim() ? { q: q.trim() } : {}));
                }}
            >
                <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder={t('referrals.admin.filters.search')}
                    aria-label={t('referrals.admin.filters.search')}
                    className="w-56"
                />
            </form>
            {codes.length === 0 ? (
                <EmptyState />
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>
                                {t('referrals.admin.codes.company')}
                            </TableHead>
                            <TableHead>
                                {t('referrals.admin.codes.code')}
                            </TableHead>
                            <TableHead>
                                {t('referrals.admin.codes.state')}
                            </TableHead>
                            <TableHead>
                                {t('referrals.admin.codes.referrals')}
                            </TableHead>
                            <TableHead>
                                {t('referrals.admin.codes.qualified')}
                            </TableHead>
                            <TableHead>
                                {t('referrals.admin.table.signedUp')}
                            </TableHead>
                            <TableHead className="text-right">
                                {t('referrals.admin.table.actions')}
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {codes.map((c) => (
                            <TableRow key={c.tenant.id}>
                                <TableCell>
                                    <Company c={c.tenant} />
                                </TableCell>
                                <TableCell className="font-mono">
                                    {c.code}
                                </TableCell>
                                <TableCell>
                                    <Badge
                                        variant="outline"
                                        className={cn(
                                            c.active
                                                ? 'border-success/40 text-success'
                                                : 'border-destructive/40 text-destructive',
                                        )}
                                        title={c.disabled_reason || undefined}
                                    >
                                        {c.active
                                            ? t('referrals.admin.codes.on')
                                            : t('referrals.admin.codes.off')}
                                    </Badge>
                                </TableCell>
                                <TableCell className="tabular-nums">
                                    {c.referrals}
                                </TableCell>
                                <TableCell className="tabular-nums">
                                    {c.qualified}
                                </TableCell>
                                <TableCell>{date(c.created_at)}</TableCell>
                                <TableCell className="text-right">
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        disabled={pending}
                                        onClick={() =>
                                            c.active
                                                ? setOff(c.tenant.id)
                                                : start(async () => {
                                                      if (
                                                          notify(
                                                              await setReferralCodeAction(
                                                                  c.tenant.id,
                                                                  true,
                                                                  '',
                                                              ),
                                                          )
                                                      )
                                                          router.refresh();
                                                  })
                                        }
                                    >
                                        <Power />
                                        {c.active
                                            ? t('referrals.admin.codes.disable')
                                            : t('referrals.admin.codes.enable')}
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            {off && (
                <ReasonDialog
                    title={t('referrals.admin.codes.disableTitle')}
                    body={t('referrals.admin.codes.disableBody')}
                    confirm={t('referrals.admin.codes.disable')}
                    destructive
                    onClose={() => setOff(null)}
                    run={(reason) => setReferralCodeAction(off, false, reason)}
                />
            )}
        </div>
    );
}

type Tier = Schemas['ReferralTier'];
type Kind = Schemas['ReferralRewardKind'];

/** The reward of kind with a default value. */
function rewardOf(kind: Kind, feature: string): Tier['reward'] {
    switch (kind) {
        case 'ai_credits':
            return { kind, credits: 500 };
        case 'message_balance':
            return { kind, balance: '100.00' };
        case 'trial_days':
            return { kind, days: 14 };
        case 'feature':
            return { kind, days: 30, feature };
        case 'period_extension':
            return { kind, months: 1 };
    }
}

function SettingsForm({
    settings,
    features,
}: {
    settings: Settings;
    features: string[];
}) {
    const t = useT();
    const router = useRouter();
    const [v, setV] = useState<Settings>(settings);
    const [pending, start] = useTransition();
    const setTier = (i: number, tier: Tier) =>
        setV({ ...v, tiers: v.tiers.map((x, j) => (j === i ? tier : x)) });
    const num = (
        key:
            | 'referee_trial_days'
            | 'hold_days'
            | 'monthly_cap'
            | 'ip_window_days'
            | 'daily_signup_threshold',
        min: number,
        max: number,
        hint?: MessageKey,
    ) => (
        <Field>
            <FieldLabel htmlFor={`rs-${key}`}>
                {t(
                    `referrals.admin.settings.${key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())}` as MessageKey,
                )}
            </FieldLabel>
            <NumberField
                id={`rs-${key}`}
                min={min}
                max={max}
                value={v[key]}
                onValueChange={(n) => setV({ ...v, [key]: n ?? min })}
            />
            {hint && <FieldDescription>{t(hint)}</FieldDescription>}
        </Field>
    );
    return (
        <form
            className="grid max-w-3xl gap-6 rounded-lg border bg-card p-5"
            data-testid="referral-settings"
            onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                    const body: Settings = {
                        ...v,
                        referee_discount_code:
                            v.referee_discount_code?.trim() || null,
                    };
                    if (notify(await saveReferralSettingsAction(body)))
                        router.refresh();
                });
            }}
        >
            <h2 className="font-medium">
                {t('referrals.admin.settings.title')}
            </h2>
            <Field orientation="horizontal">
                <Switch
                    id="rs-enabled"
                    checked={v.enabled}
                    onCheckedChange={(c) => setV({ ...v, enabled: c })}
                    data-testid="referral-settings-enabled"
                />
                <div className="grid gap-1">
                    <FieldLabel htmlFor="rs-enabled">
                        {t('referrals.admin.settings.enabled')}
                    </FieldLabel>
                    <FieldDescription>
                        {t('referrals.admin.settings.enabledHint')}
                    </FieldDescription>
                </div>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
                {num('referee_trial_days', 0, 90)}
                <Field>
                    <FieldLabel htmlFor="rs-code">
                        {t('referrals.admin.settings.refereeDiscountCode')}
                    </FieldLabel>
                    <Input
                        id="rs-code"
                        value={v.referee_discount_code ?? ''}
                        onChange={(e) =>
                            setV({
                                ...v,
                                referee_discount_code: e.target.value,
                            })
                        }
                        lang="en"
                        className="uppercase"
                        maxLength={40}
                    />
                    <FieldDescription>
                        {t('referrals.admin.settings.refereeDiscountCodeHint')}
                    </FieldDescription>
                </Field>
                {num(
                    'hold_days',
                    0,
                    90,
                    'referrals.admin.settings.holdDaysHint',
                )}
                {num('monthly_cap', 1, 1000)}
                {num('ip_window_days', 1, 365)}
                {num('daily_signup_threshold', 1, 1000)}
            </div>
            <div className="grid gap-3">
                <div>
                    <h3 className="text-sm font-medium">
                        {t('referrals.admin.settings.tiers')}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        {t('referrals.admin.settings.tiersHint')}
                    </p>
                </div>
                {v.tiers.map((tier, i) => (
                    <TierRow
                        key={i}
                        tier={tier}
                        features={features}
                        onChange={(x) => setTier(i, x)}
                        onRemove={() =>
                            setV({
                                ...v,
                                tiers: v.tiers.filter((_, j) => j !== i),
                            })
                        }
                    />
                ))}
                <div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={v.tiers.length >= 20}
                        onClick={() =>
                            setV({
                                ...v,
                                tiers: [
                                    ...v.tiers,
                                    {
                                        referrals:
                                            Math.max(
                                                0,
                                                ...v.tiers.map(
                                                    (x) => x.referrals,
                                                ),
                                            ) + 1,
                                        reward: rewardOf(
                                            'ai_credits',
                                            features[0] ?? '',
                                        ),
                                    },
                                ],
                            })
                        }
                    >
                        <Plus />
                        {t('referrals.admin.settings.addTier')}
                    </Button>
                </div>
            </div>
            <div>
                <Button
                    type="submit"
                    disabled={pending}
                    data-testid="referral-settings-save"
                >
                    {pending && <Spinner />}
                    {t('common.save')}
                </Button>
            </div>
        </form>
    );
}

function TierRow({
    tier,
    features,
    onChange,
    onRemove,
}: {
    tier: Tier;
    features: string[];
    onChange: (t: Tier) => void;
    onRemove: () => void;
}) {
    const t = useT();
    const r = tier.reward;
    const set = (reward: Tier['reward']) => onChange({ ...tier, reward });
    return (
        <div
            className="flex flex-wrap items-end gap-3 rounded-lg border p-3"
            data-testid="referral-tier-row"
        >
            <Field className="w-36">
                <FieldLabel>
                    {t('referrals.admin.settings.referrals')}
                </FieldLabel>
                <NumberField
                    min={1}
                    max={1000}
                    value={tier.referrals}
                    onValueChange={(n) =>
                        onChange({ ...tier, referrals: n ?? 1 })
                    }
                />
            </Field>
            <Field className="w-56">
                <FieldLabel>{t('referrals.admin.settings.kind')}</FieldLabel>
                <Select
                    value={r.kind}
                    onValueChange={(k) =>
                        set(rewardOf(k as Kind, features[0] ?? ''))
                    }
                >
                    <SelectTrigger>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {REFERRAL_REWARD_KINDS.map((k) => (
                            <SelectItem key={k} value={k}>
                                {t(
                                    `referrals.admin.settings.kinds.${k}` as MessageKey,
                                )}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </Field>
            {r.kind === 'ai_credits' && (
                <Field className="w-36">
                    <FieldLabel>
                        {t('referrals.admin.settings.value')}
                    </FieldLabel>
                    <NumberField
                        min={1}
                        value={r.credits ?? 1}
                        onValueChange={(n) => set({ ...r, credits: n ?? 1 })}
                    />
                </Field>
            )}
            {r.kind === 'message_balance' && (
                <Field className="w-36">
                    <FieldLabel>
                        {t('referrals.admin.settings.value')}
                    </FieldLabel>
                    <Input
                        inputMode="decimal"
                        value={r.balance ?? ''}
                        onChange={(e) => set({ ...r, balance: e.target.value })}
                    />
                </Field>
            )}
            {(r.kind === 'trial_days' || r.kind === 'feature') && (
                <Field className="w-28">
                    <FieldLabel>
                        {t('referrals.admin.settings.daysUnit')}
                    </FieldLabel>
                    <NumberField
                        min={1}
                        max={366}
                        value={r.days ?? 1}
                        onValueChange={(n) => set({ ...r, days: n ?? 1 })}
                    />
                </Field>
            )}
            {r.kind === 'feature' && (
                <Field className="w-48">
                    <FieldLabel>
                        {t('referrals.admin.settings.feature')}
                    </FieldLabel>
                    <Select
                        value={r.feature ?? ''}
                        onValueChange={(f) => set({ ...r, feature: f })}
                    >
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {features.map((f) => (
                                <SelectItem key={f} value={f}>
                                    {f}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>
            )}
            {r.kind === 'period_extension' && (
                <>
                    <Field className="w-28">
                        <FieldLabel>
                            {t('referrals.admin.settings.value')}
                        </FieldLabel>
                        <NumberField
                            min={1}
                            max={r.months ? 12 : 366}
                            value={r.months ?? r.days ?? 1}
                            onValueChange={(n) =>
                                set(
                                    r.months
                                        ? { kind: r.kind, months: n ?? 1 }
                                        : { kind: r.kind, days: n ?? 1 },
                                )
                            }
                        />
                    </Field>
                    <Field className="w-32">
                        <FieldLabel>
                            {t('referrals.admin.settings.unit')}
                        </FieldLabel>
                        <Select
                            value={r.months ? 'months' : 'days'}
                            onValueChange={(u) =>
                                set(
                                    u === 'months'
                                        ? { kind: r.kind, months: 1 }
                                        : { kind: r.kind, days: 30 },
                                )
                            }
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="months">
                                    {t('referrals.admin.settings.monthsUnit')}
                                </SelectItem>
                                <SelectItem value="days">
                                    {t('referrals.admin.settings.daysUnit')}
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </Field>
                </>
            )}
            <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('referrals.admin.settings.removeTier')}
                title={t('referrals.admin.settings.removeTier')}
                onClick={onRemove}
                className="ml-auto"
            >
                <Trash2 />
            </Button>
        </div>
    );
}
