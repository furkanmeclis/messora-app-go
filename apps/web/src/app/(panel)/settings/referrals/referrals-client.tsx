'use client';

import { CheckCircle2, Circle, Gift, Info, PartyPopper } from 'lucide-react';
import { CopyButton } from '@/components/billing';
import { useFormatDate } from '@/components/display-preferences';
import {
    ReferralStatusBadge,
    RewardStatusBadge,
    useDiscountSummary,
    useRewardSummary,
} from '@/components/referrals';
import { Badge } from '@/components/ui/badge';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Section } from '../section';

type Overview = Schemas['ReferralOverview'];

/** Settings → Referrals. */
export function ReferralsPanel({ overview: o }: { overview: Overview }) {
    const t = useT();
    return (
        <div className="max-w-5xl space-y-6" data-testid="referrals-page">
            {!o.enabled && (
                <Notice testId="referrals-paused">
                    {t('referrals.paused')}
                </Notice>
            )}
            {o.enabled && !o.code_active && (
                <Notice testId="referrals-code-off">
                    {t('referrals.codeOff')}
                </Notice>
            )}
            {o.invited && <Invited invited={o.invited} />}
            <Share overview={o} />
            <Tiers overview={o} />
            <Referrals overview={o} />
            <Rewards overview={o} />
        </div>
    );
}

function Notice({
    children,
    testId,
}: {
    children: React.ReactNode;
    testId?: string;
}) {
    return (
        <div
            className="flex items-start gap-2 rounded-xl border border-warning/50 bg-warning/10 px-4 py-3 text-sm"
            data-testid={testId}
        >
            <Info className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>{children}</span>
        </div>
    );
}

function Invited({ invited }: { invited: NonNullable<Overview['invited']> }) {
    const t = useT();
    const discount = useDiscountSummary();
    return (
        <div
            className="flex items-start gap-3 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm"
            data-testid="referrals-invited"
        >
            <PartyPopper className="mt-0.5 size-4 shrink-0 text-success" />
            <div className="space-y-1">
                <p className="font-medium">{t('referrals.invited.title')}</p>
                {invited.trial_days > 0 && (
                    <p>
                        {t('referrals.invited.trial', {
                            days: String(invited.trial_days),
                        })}
                    </p>
                )}
                {invited.discount && (
                    <p>
                        {t('referrals.invited.discount', {
                            discount: discount(invited.discount),
                        })}
                    </p>
                )}
            </div>
        </div>
    );
}

function Share({ overview: o }: { overview: Overview }) {
    const t = useT();
    const discount = useDiscountSummary();
    const steps = [
        t('referrals.how.share'),
        o.referee_trial_days > 0
            ? t('referrals.how.trial', { days: String(o.referee_trial_days) })
            : null,
        o.referee_discount
            ? t('referrals.how.discount', {
                  discount: discount(o.referee_discount),
              })
            : null,
        o.hold_days > 0
            ? t('referrals.how.hold', { days: String(o.hold_days) })
            : t('referrals.how.holdNone'),
        t('referrals.how.tiers'),
        t('referrals.how.cap', { n: String(o.monthly_cap) }),
        t('referrals.how.fair'),
    ].filter((s): s is string => !!s);
    return (
        <Section
            title={t('referrals.share.title')}
            description={t('referrals.share.description')}
        >
            <div className="grid gap-4 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                <Field label={t('referrals.share.code')}>
                    <code
                        className="font-mono text-lg font-semibold tracking-widest"
                        data-testid="referral-code"
                    >
                        {o.code}
                    </code>
                    <CopyButton
                        value={o.code}
                        label={t('referrals.share.copyCode')}
                        testId="referral-copy-code"
                    />
                </Field>
                <Field label={t('referrals.share.link')}>
                    <span
                        className="min-w-0 truncate font-mono text-sm"
                        data-testid="referral-link"
                    >
                        {o.link}
                    </span>
                    <CopyButton
                        value={o.link}
                        label={t('referrals.share.copyLink')}
                        testId="referral-copy-link"
                    />
                </Field>
            </div>
            <div>
                <h3 className="mb-2 text-sm font-medium">
                    {t('referrals.how.title')}
                </h3>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                    {steps.map((s) => (
                        <li key={s}>{s}</li>
                    ))}
                </ol>
            </div>
        </Section>
    );
}

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">
                {label}
            </div>
            <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2">
                {children}
            </div>
        </div>
    );
}

function Tiers({ overview: o }: { overview: Overview }) {
    const t = useT();
    const reward = useRewardSummary();
    const next = o.next_tier;
    return (
        <Section title={t('referrals.tiers.title')}>
            {o.tiers.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('referrals.tiers.none')}
                </p>
            ) : (
                <>
                    <p className="text-sm" data-testid="referral-progress">
                        {next
                            ? t('referrals.tiers.progress', {
                                  qualified: String(o.qualified),
                                  remaining: String(next.remaining),
                              })
                            : t('referrals.tiers.allReached', {
                                  qualified: String(o.qualified),
                              })}
                    </p>
                    {next && (
                        <div
                            className="h-2 overflow-hidden rounded-full bg-muted"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={next.referrals}
                            aria-valuenow={o.qualified}
                        >
                            <div
                                className="h-full rounded-full bg-primary"
                                style={{
                                    width: `${Math.min(100, (o.qualified / next.referrals) * 100)}%`,
                                }}
                            />
                        </div>
                    )}
                    <ul className="divide-y rounded-xl border">
                        {o.tiers.map((tier) => {
                            const reached = o.qualified >= tier.referrals;
                            const isNext = next?.referrals === tier.referrals;
                            return (
                                <li
                                    key={tier.referrals}
                                    className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm"
                                    data-testid="referral-tier"
                                >
                                    {reached ? (
                                        <CheckCircle2 className="size-4 text-success" />
                                    ) : (
                                        <Circle className="size-4 text-muted-foreground" />
                                    )}
                                    <span className="w-44 shrink-0 text-muted-foreground">
                                        {tier.referrals === 1
                                            ? t('referrals.tiers.tierOne')
                                            : t('referrals.tiers.tier', {
                                                  n: String(tier.referrals),
                                              })}
                                    </span>
                                    <span className="min-w-40 flex-1 font-medium">
                                        <Gift className="mr-1.5 inline size-4 text-primary" />
                                        {reward(tier.reward)}
                                    </span>
                                    {reached && (
                                        <Badge
                                            variant="outline"
                                            className="border-success/40 bg-success/10 text-success"
                                        >
                                            {t('referrals.tiers.reached')}
                                        </Badge>
                                    )}
                                    {isNext && (
                                        <Badge variant="outline">
                                            {t('referrals.tiers.next')}
                                        </Badge>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
        </Section>
    );
}

function Referrals({ overview: o }: { overview: Overview }) {
    const t = useT();
    const date = useFormatDate();
    return (
        <Section
            title={t('referrals.list.title')}
            description={t('referrals.list.description')}
        >
            {o.referrals.length === 0 ? (
                <p
                    className="text-sm text-muted-foreground"
                    data-testid="referrals-empty"
                >
                    {t('referrals.list.empty')}
                </p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('referrals.list.company')}</TableHead>
                            <TableHead>
                                {t('referrals.list.signedUp')}
                            </TableHead>
                            <TableHead>{t('referrals.list.status')}</TableHead>
                            <TableHead>{t('referrals.list.detail')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {o.referrals.map((r) => (
                            <TableRow key={r.id} data-testid="referral-row">
                                <TableCell className="font-medium">
                                    {r.company}
                                </TableCell>
                                <TableCell>{date(r.signed_up_at)}</TableCell>
                                <TableCell>
                                    <ReferralStatusBadge status={r.status} />
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground">
                                    {r.status === 'qualified' && r.qualified_at
                                        ? t('referrals.list.countedOn', {
                                              date: date(r.qualified_at),
                                          })
                                        : r.status === 'on_hold' && r.hold_until
                                          ? t('referrals.list.countsOn', {
                                                date: date(r.hold_until),
                                            })
                                          : r.paid_at
                                            ? t('referrals.list.paidOn', {
                                                  date: date(r.paid_at),
                                              })
                                            : '—'}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Section>
    );
}

function Rewards({ overview: o }: { overview: Overview }) {
    const t = useT();
    const date = useFormatDate();
    const reward = useRewardSummary();
    const until = (g: Schemas['ReferralGranted']) =>
        g.period_ends_at ??
        g.feature_expires_at ??
        g.credits_expire_at ??
        g.trial_ends_at;
    return (
        <Section title={t('referrals.rewards.title')}>
            {o.rewards.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('referrals.rewards.empty')}
                </p>
            ) : (
                <>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('referrals.rewards.tier')}
                                </TableHead>
                                <TableHead>
                                    {t('referrals.rewards.reward')}
                                </TableHead>
                                <TableHead>
                                    {t('referrals.rewards.status')}
                                </TableHead>
                                <TableHead>
                                    {t('referrals.rewards.date')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {o.rewards.map((w) => {
                                const u = until(w.granted);
                                return (
                                    <TableRow
                                        key={w.id}
                                        data-testid="reward-row"
                                    >
                                        <TableCell>
                                            {w.tier === 1
                                                ? t('referrals.tiers.tierOne')
                                                : t('referrals.tiers.tier', {
                                                      n: String(w.tier),
                                                  })}
                                        </TableCell>
                                        <TableCell className="font-medium">
                                            {reward(w.reward)}
                                            {u && w.status === 'granted' && (
                                                <span className="ml-1 text-xs font-normal text-muted-foreground">
                                                    {t(
                                                        'referrals.rewards.until',
                                                        {
                                                            date: date(u),
                                                        },
                                                    )}
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <RewardStatusBadge
                                                status={w.status}
                                            />
                                        </TableCell>
                                        <TableCell
                                            className={cn(
                                                'text-sm',
                                                !w.granted_at &&
                                                    'text-muted-foreground',
                                            )}
                                        >
                                            {date(w.granted_at ?? w.created_at)}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                    {o.rewards.some((w) => w.status === 'pending') && (
                        <p className="text-xs text-muted-foreground">
                            {t('referrals.rewards.pendingHint')}
                        </p>
                    )}
                </>
            )}
        </Section>
    );
}
