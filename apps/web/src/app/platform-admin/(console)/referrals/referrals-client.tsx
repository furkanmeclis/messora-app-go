'use client';

import { createContext, useContext, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Gift, Plus, Power, Trash2, Undo2, X } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDate } from '@/components/display-preferences';
import {
    ExtensionBenefitFields,
    type ExtensionOption,
} from '@/components/extension-benefit-fields';
import { notify } from '@/components/notify';
import {
    ReferralStatusBadge,
    RewardStatusBadge,
    useRewardSummary,
} from '@/components/referrals';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    benefitDraftOf,
    benefitOf,
    benefitRaw,
    validateBenefit,
} from '@/lib/extension-benefit';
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
import {
    CsvButton,
    DetailSheet,
    EmptyState,
    Facts,
    FilterSelect,
    useUrlParams,
    type AdminClientColumn,
} from '../admin-table';
import { ConfirmReason } from '../confirm-reason';
import { ViewChips } from '../list-page';

type Referral = Schemas['PlatformReferral'];
type Reward = Schemas['PlatformReferralReward'];
type Code = Schemas['PlatformReferralCode'];
type Settings = Schemas['ReferralSettings'];

/** The programme's totals (above the views). */
export function ReferralStats({
    stats: s,
}: {
    stats: Schemas['ReferralStats'];
}) {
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

/** The programme's views: queue, referrals, rewards, codes, settings. */
export function ReferralViews({
    tab,
    review,
}: {
    tab: ReferralTab;
    review: number;
}) {
    const t = useT();
    return (
        <ViewChips
            label={t('referrals.admin.title')}
            items={REFERRAL_TABS.map((x) => ({
                href: `/referrals?tab=${x}`,
                label: t(`referrals.admin.tabs.${x}` as MessageKey),
                active: tab === x,
                count: x === 'review' ? review : undefined,
                testId: `referrals-tab-${x}`,
            }))}
        />
    );
}

/** The status and flagged filters of the referrals view. */
export function ReferralSelects() {
    const t = useT();
    const { params, set } = useUrlParams();
    return (
        <>
            <FilterSelect
                param="status"
                label={t('referrals.admin.filters.all')}
                ariaLabel={t('referrals.admin.filters.status')}
                options={REFERRAL_STATUSES.map((s) => ({
                    value: s,
                    label: t(`referrals.statuses.${s}` as MessageKey),
                }))}
            />
            <label className="flex items-center gap-2 text-sm">
                <Switch
                    checked={params.get('flagged') === '1'}
                    onCheckedChange={(c) => set({ flagged: c ? '1' : null })}
                />
                {t('referrals.admin.filters.flagged')}
            </label>
        </>
    );
}

/** The published extensions a tier's extension reward may name. */
const ExtensionOptions = createContext<ExtensionOption[]>([]);

export function ReferralsAdmin({
    tab,
    settings,
    referrals,
    rewards,
    codes,
    features,
    extensions,
}: {
    tab: ReferralTab;
    settings: Settings;
    referrals: Referral[];
    rewards: Reward[];
    codes: Code[];
    features: string[];
    extensions: ExtensionOption[];
}) {
    return (
        <ExtensionOptions.Provider value={extensions}>
            {(tab === 'review' || tab === 'all') && (
                <ReferralTable referrals={referrals} />
            )}
            {tab === 'rewards' && <RewardTable rewards={rewards} />}
            {tab === 'codes' && <CodeTable codes={codes} />}
            {tab === 'settings' && (
                <SettingsForm settings={settings} features={features} />
            )}
        </ExtensionOptions.Provider>
    );
}

function Empty() {
    const t = useT();
    return (
        <EmptyState icon={<Gift />} title={t('referrals.admin.table.empty')} />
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

/** Runs a reason action, then reloads the page's data. */
function useReasonRun() {
    const router = useRouter();
    return async (r: Parameters<typeof notify>[0]) => {
        const ok = notify(r);
        if (ok) router.refresh();
        return ok;
    };
}

/** The decisions a referral allows (approve, reject, revoke). */
function ReferralActions({
    r,
    size = 'xs',
}: {
    r: Referral;
    size?: 'xs' | 'sm';
}) {
    const t = useT();
    const run = useReasonRun();
    const decide = (mode: 'approve' | 'reject' | 'revoke') => (
        <ConfirmReason
            key={mode}
            size={size}
            variant={mode === 'approve' ? 'default' : 'outline'}
            icon={
                mode === 'approve' ? (
                    <Check />
                ) : mode === 'reject' ? (
                    <X />
                ) : (
                    <Undo2 />
                )
            }
            label={t(`referrals.admin.actions.${mode}`)}
            title={t(`referrals.admin.actions.${mode}Title`)}
            description={t(`referrals.admin.actions.${mode}Body`)}
            reasonLabel={
                mode === 'approve'
                    ? t('referrals.admin.actions.reasonOptional')
                    : t('referrals.admin.actions.reason')
            }
            minLength={mode === 'approve' ? 0 : 3}
            destructive={mode !== 'approve'}
            testId={`admin-referral-${mode}`}
            onConfirm={async (reason) =>
                run(await decideReferralAction(r.id, mode, reason))
            }
        />
    );
    return (
        <div className="flex justify-end gap-1">
            {r.status === 'review' && decide('approve')}
            {['signed_up', 'on_hold', 'review'].includes(r.status) &&
                decide('reject')}
            {r.status === 'qualified' && decide('revoke')}
        </div>
    );
}

function ReferralTable({ referrals }: { referrals: Referral[] }) {
    const t = useT();
    const date = useFormatDate();
    const [open, setOpen] = useState<string | null>(null);
    const shown = referrals.find((r) => r.id === open) ?? null;
    const flags = (r: Referral) => (
        <div className="flex flex-wrap gap-1">
            {r.flags.map((f) => (
                <Badge
                    key={f}
                    variant="outline"
                    className="border-warning/50 text-warning"
                >
                    {t(`referrals.admin.flags.${f}` as MessageKey)}
                </Badge>
            ))}
        </div>
    );
    const columns: AdminClientColumn<Referral>[] = [
        {
            id: 'referrer',
            header: t('referrals.admin.table.referrer'),
            hideable: false,
            sortValue: (r) => r.referrer.name,
            csv: (r) => r.referrer.name,
            cell: (r) => (
                <div>
                    <Company c={r.referrer} />
                    <div className="font-mono text-xs text-muted-foreground">
                        {r.code}
                    </div>
                </div>
            ),
        },
        {
            id: 'referee',
            header: t('referrals.admin.table.referee'),
            sortValue: (r) => r.referee.name,
            csv: (r) => r.referee.name,
            cell: (r) => <Company c={r.referee} />,
        },
        {
            id: 'status',
            header: t('referrals.admin.table.status'),
            sortValue: (r) => r.status,
            csv: (r) => r.status,
            cell: (r) => (
                <div>
                    <ReferralStatusBadge status={r.status} />
                    {r.reason && (
                        <div
                            className="mt-1 max-w-56 truncate text-xs text-muted-foreground"
                            title={r.reason}
                        >
                            {r.reason}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'flags',
            header: t('referrals.admin.table.flags'),
            csv: (r) => r.flags.join(' '),
            cell: flags,
        },
        {
            id: 'signedUp',
            header: t('referrals.admin.table.signedUp'),
            sortValue: (r) => r.created_at,
            csv: (r) => r.created_at,
            cell: (r) => date(r.created_at),
        },
        {
            id: 'paid',
            header: t('referrals.admin.table.paid'),
            sortValue: (r) => r.first_paid_at,
            csv: (r) => r.first_paid_at,
            cell: (r) => (
                <div>
                    {r.first_paid_at ? date(r.first_paid_at) : '—'}
                    {r.status === 'on_hold' && r.hold_until && (
                        <div className="text-xs text-muted-foreground">
                            {t('referrals.admin.table.hold')}:{' '}
                            {date(r.hold_until)}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'ip',
            header: t('referrals.admin.table.ip'),
            csv: (r) => r.signup_ip,
            cell: (r) => (
                <div className="font-mono text-xs">
                    {r.signup_ip ?? '—'}
                    {r.email_domain && (
                        <div className="text-muted-foreground">
                            @{r.email_domain}
                        </div>
                    )}
                </div>
            ),
        },
    ];
    return (
        <>
            <ClientDataTable
                rows={referrals}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="admin:referrals"
                initialSort="-signedUp"
                rowTestId="admin-referral"
                onRowClick={(r) => setOpen(r.id)}
                rowActions={(r) => <ReferralActions r={r} />}
                toolbar={
                    <CsvButton
                        rows={referrals}
                        columns={columns}
                        name="referrals"
                    />
                }
                empty={<Empty />}
            />
            <DetailSheet
                open={shown !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={shown?.referee.name}
                description={
                    shown && <ReferralStatusBadge status={shown.status} />
                }
                footer={shown && <ReferralActions r={shown} size="sm" />}
            >
                {shown && (
                    <Facts
                        items={[
                            {
                                label: t('referrals.admin.table.referrer'),
                                value: <Company c={shown.referrer} />,
                            },
                            {
                                label: t('referrals.admin.table.code'),
                                value: shown.code,
                                mono: true,
                            },
                            {
                                label: t('referrals.admin.table.referee'),
                                value: <Company c={shown.referee} />,
                            },
                            {
                                label: t('referrals.admin.table.reason'),
                                value: shown.reason || null,
                            },
                            {
                                label: t('referrals.admin.table.flags'),
                                value: shown.flags.length ? flags(shown) : null,
                            },
                            {
                                label: t('referrals.admin.table.signedUp'),
                                value: date(shown.created_at),
                            },
                            {
                                label: t('referrals.admin.table.paid'),
                                value: shown.first_paid_at
                                    ? date(shown.first_paid_at)
                                    : null,
                            },
                            {
                                label: t('referrals.admin.table.hold'),
                                value: shown.hold_until
                                    ? date(shown.hold_until)
                                    : null,
                            },
                            {
                                label: t('referrals.admin.table.ip'),
                                value:
                                    [
                                        shown.signup_ip,
                                        shown.email_domain &&
                                            `@${shown.email_domain}`,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ') || null,
                                mono: true,
                            },
                        ]}
                    />
                )}
            </DetailSheet>
        </>
    );
}

function RewardTable({ rewards }: { rewards: Reward[] }) {
    const t = useT();
    const date = useFormatDate();
    const summary = useRewardSummary();
    const run = useReasonRun();
    const columns: AdminClientColumn<Reward>[] = [
        {
            id: 'company',
            header: t('referrals.admin.rewards.company'),
            hideable: false,
            sortValue: (w) => w.tenant.name,
            csv: (w) => w.tenant.name,
            cell: (w) => <Company c={w.tenant} />,
        },
        {
            id: 'tier',
            header: t('referrals.admin.rewards.tier'),
            sortValue: (w) => w.tier,
            csv: (w) => w.tier,
            cell: (w) => <span className="tabular-nums">{w.tier}</span>,
        },
        {
            id: 'reward',
            header: t('referrals.admin.rewards.reward'),
            csv: (w) => summary(w.reward),
            cell: (w) => summary(w.reward),
        },
        {
            id: 'status',
            header: t('referrals.admin.rewards.status'),
            sortValue: (w) => w.status,
            csv: (w) => w.status,
            cell: (w) => (
                <div>
                    <RewardStatusBadge status={w.status} />
                    {(w.last_error || w.revoke_reason) && (
                        <div
                            className="mt-1 max-w-64 truncate text-xs text-muted-foreground"
                            title={w.revoke_reason || w.last_error}
                        >
                            {w.revoke_reason || w.last_error}
                        </div>
                    )}
                </div>
            ),
        },
        {
            id: 'granted',
            header: t('referrals.admin.rewards.granted'),
            sortValue: (w) => w.granted_at,
            csv: (w) => w.granted_at,
            cell: (w) => (w.granted_at ? date(w.granted_at) : '—'),
        },
        {
            id: 'attempts',
            header: t('referrals.admin.rewards.attempts'),
            sortValue: (w) => w.attempts,
            csv: (w) => w.attempts,
            cell: (w) => <span className="tabular-nums">{w.attempts}</span>,
        },
    ];
    return (
        <ClientDataTable
            rows={rewards}
            columns={columns}
            rowId={(w) => w.id}
            storageKey="admin:referral-rewards"
            initialSort="-granted"
            rowTestId="admin-referral-reward"
            searchText={(w) => `${w.tenant.name} ${w.tenant.slug}`}
            rowActions={(w) =>
                w.status !== 'revoked' && (
                    <ConfirmReason
                        size="xs"
                        icon={<Undo2 />}
                        label={t('referrals.admin.rewards.revoke')}
                        title={t('referrals.admin.rewards.revokeTitle')}
                        description={t('referrals.admin.rewards.revokeBody')}
                        reasonLabel={t('referrals.admin.actions.reason')}
                        destructive
                        testId="admin-referral-reward-revoke"
                        onConfirm={async (reason) =>
                            run(await revokeReferralRewardAction(w.id, reason))
                        }
                    />
                )
            }
            toolbar={
                <CsvButton
                    rows={rewards}
                    columns={columns}
                    name="referral-rewards"
                />
            }
            empty={<Empty />}
            noMatch={<EmptyState title={t('table.noMatch')} />}
        />
    );
}

function CodeTable({ codes }: { codes: Code[] }) {
    const t = useT();
    const router = useRouter();
    const date = useFormatDate();
    const run = useReasonRun();
    const [pending, start] = useTransition();
    const columns: AdminClientColumn<Code>[] = [
        {
            id: 'company',
            header: t('referrals.admin.codes.company'),
            hideable: false,
            sortValue: (c) => c.tenant.name,
            csv: (c) => c.tenant.name,
            cell: (c) => <Company c={c.tenant} />,
        },
        {
            id: 'code',
            header: t('referrals.admin.codes.code'),
            sortValue: (c) => c.code,
            csv: (c) => c.code,
            cell: (c) => <span className="font-mono">{c.code}</span>,
        },
        {
            id: 'state',
            header: t('referrals.admin.codes.state'),
            csv: (c) => (c.active ? 'on' : 'off'),
            cell: (c) => (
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
            ),
        },
        {
            id: 'referrals',
            header: t('referrals.admin.codes.referrals'),
            sortValue: (c) => c.referrals,
            csv: (c) => c.referrals,
            cell: (c) => <span className="tabular-nums">{c.referrals}</span>,
        },
        {
            id: 'qualified',
            header: t('referrals.admin.codes.qualified'),
            sortValue: (c) => c.qualified,
            csv: (c) => c.qualified,
            cell: (c) => <span className="tabular-nums">{c.qualified}</span>,
        },
        {
            id: 'created',
            header: t('referrals.admin.table.signedUp'),
            sortValue: (c) => c.created_at,
            csv: (c) => c.created_at,
            cell: (c) => date(c.created_at),
        },
    ];
    return (
        <ClientDataTable
            rows={codes}
            columns={columns}
            rowId={(c) => c.tenant.id}
            storageKey="admin:referral-codes"
            initialSort="company"
            rowTestId="admin-referral-code"
            rowActions={(c) =>
                c.active ? (
                    <ConfirmReason
                        size="xs"
                        icon={<Power />}
                        label={t('referrals.admin.codes.disable')}
                        title={t('referrals.admin.codes.disableTitle')}
                        description={t('referrals.admin.codes.disableBody')}
                        reasonLabel={t('referrals.admin.actions.reason')}
                        destructive
                        testId="admin-referral-code-disable"
                        onConfirm={async (reason) =>
                            run(
                                await setReferralCodeAction(
                                    c.tenant.id,
                                    false,
                                    reason,
                                ),
                            )
                        }
                    />
                ) : (
                    <Button
                        size="xs"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                            start(async () => {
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
                        {t('referrals.admin.codes.enable')}
                    </Button>
                )
            }
            toolbar={
                <CsvButton
                    rows={codes}
                    columns={columns}
                    name="referral-codes"
                />
            }
            empty={<Empty />}
        />
    );
}

type Tier = Schemas['ReferralTier'];
type Kind = (typeof REFERRAL_REWARD_KINDS)[number];

/** Whether a tier's extension reward cannot be sent as typed. */
const tierInvalid = (tier: Tier) =>
    tier.reward.kind === 'extension' &&
    Object.keys(validateBenefit(benefitDraftOf(tier.reward.extension_benefit)))
        .length > 0;

/** A tier as the API takes it: an extension reward's values normalised. */
const tierBody = (tier: Tier): Tier =>
    tier.reward.kind === 'extension' && tier.reward.extension_benefit
        ? {
              ...tier,
              reward: {
                  ...tier.reward,
                  extension_benefit: benefitOf(
                      benefitDraftOf(tier.reward.extension_benefit),
                  ),
              },
          }
        : tier;

/** The reward of kind with a default value. */
function rewardOf(kind: Kind, feature: string, extension = ''): Tier['reward'] {
    switch (kind) {
        case 'extension':
            return {
                kind,
                extension_benefit: { extension, benefit: 'free', months: null },
            };
        case 'ai_credits':
            return { kind, credits: 500 };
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
                        tiers: v.tiers.map(tierBody),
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
                    disabled={pending || v.tiers.some(tierInvalid)}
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
    const extensions = useContext(ExtensionOptions);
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
                        set(
                            rewardOf(
                                k as Kind,
                                features[0] ?? '',
                                extensions[0]?.key,
                            ),
                        )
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
            {r.kind === 'extension' && (
                <ExtensionBenefitFields
                    className="w-full"
                    idPrefix={`tier-${tier.referrals}`}
                    value={benefitDraftOf(r.extension_benefit)}
                    onChange={(d) =>
                        set({ kind: r.kind, extension_benefit: benefitRaw(d) })
                    }
                    extensions={extensions}
                    showErrors
                />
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
