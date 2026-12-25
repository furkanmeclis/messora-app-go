'use client';

import Link from 'next/link';
import {
    AlertCircle,
    ShieldBan,
    ShieldCheck,
    TriangleAlert,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Spinner } from '@/components/ui/spinner';
import { useNumbers, useT } from '@/i18n/client';
import { refusedCount, sortReasons } from '@/lib/consent';
import { needsGate } from '@/lib/iys';
import type { ActionResult, Schemas } from '@/lib/types';
import type { Preflight } from './actions';

type Reason = Schemas['PreflightReason'];

/** The consent check of the review step (POST /campaigns/preflight). */
export function PreflightPanel({
    result,
    canManageSettings,
    consentedOnly = false,
    onConsentedOnly,
    includeUnknown = false,
    onIncludeUnknown,
    onGate,
}: {
    /** undefined while checking. */
    result: ActionResult<Preflight> | undefined;
    canManageSettings: boolean;
    /** The audience skips Turkish numbers without recorded consent. */
    consentedOnly?: boolean;
    onConsentedOnly?: (v: boolean) => void;
    /** The audience also gets marketing without recorded consent. */
    includeUnknown?: boolean;
    onIncludeUnknown?: (v: boolean) => void;
    /** Opens the İYS dialog. */
    onGate?: () => void;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    if (!result) {
        return (
            <p
                className="flex items-center gap-2 text-sm text-muted-foreground"
                role="status"
                data-testid="campaign-preflight"
                data-state="loading"
            >
                <Spinner /> {t('consent.preflight.checking')}
            </p>
        );
    }
    if (!result.ok) {
        return (
            <Alert
                variant="destructive"
                data-testid="campaign-preflight"
                data-state="error"
            >
                <AlertCircle />
                <AlertDescription>
                    {t('consent.preflight.failed', {
                        message: result.message,
                    })}
                </AlertDescription>
            </Alert>
        );
    }
    const p = result.data;
    const refused = refusedCount(p.blocked_reasons);
    const unknown = p.unknown_consent ?? 0;
    const limit = p.contact_limit ?? null;
    const used = p.contacts_used ?? 0;
    const added = p.new_contacts ?? 0;
    const overLimit = limit !== null && used + added > limit;
    const tail =
        refused > 0
            ? t('consent.preflight.refused', { n: fmt(refused) })
            : p.blocked > 0
              ? t('consent.preflight.blockedOnly', { n: fmt(p.blocked) })
              : t('consent.preflight.allClear');

    return (
        <section
            className="space-y-4 rounded-lg border p-4"
            aria-labelledby="preflight-title"
            data-testid="campaign-preflight"
            data-state="ready"
        >
            <div className="space-y-1">
                <h3 id="preflight-title" className="font-medium">
                    {t('consent.preflight.title')}
                </h3>
                <p className="text-sm" data-testid="preflight-summary">
                    {t('consent.preflight.audience', {
                        count: p.total,
                        n: fmt(p.total),
                    })}
                    {tail}
                </p>
                <p
                    className="flex items-center gap-1.5 text-sm font-medium"
                    data-testid="preflight-eligible"
                    data-count={p.eligible}
                >
                    <ShieldCheck className="size-4 text-success" aria-hidden />
                    {p.warned > 0
                        ? t('consent.preflight.eligibleWarned', {
                              n: fmt(p.eligible),
                              warned: fmt(p.warned),
                          })
                        : t('consent.preflight.eligible', {
                              n: fmt(p.eligible),
                          })}
                </p>
                <p className="text-xs text-muted-foreground">
                    {t(`consent.preflight.category.${p.category}`)}
                </p>
            </div>

            {p.name_problem && (
                <Alert variant="destructive" data-testid="preflight-name">
                    <TriangleAlert />
                    <AlertDescription>
                        {t(`channels.numbers.nameProblem.${p.name_problem}`)}
                    </AlertDescription>
                </Alert>
            )}

            {p.throughput_cap_mps != null && (
                <Alert data-testid="preflight-cap">
                    <TriangleAlert className="text-amber-600" />
                    <AlertDescription>
                        {t('channels.numbers.capWarning', {
                            mps: p.throughput_cap_mps,
                        })}
                    </AlertDescription>
                </Alert>
            )}

            {limit !== null && (added > 0 || overLimit) && (
                <Alert
                    variant={overLimit ? 'destructive' : 'default'}
                    data-testid="preflight-contacts"
                    data-over={overLimit}
                >
                    {overLimit ? <AlertCircle /> : <TriangleAlert />}
                    <AlertDescription>
                        {t(
                            overLimit
                                ? 'consent.preflight.overContactLimit'
                                : 'consent.preflight.newContacts',
                            {
                                n: fmt(added),
                                used: fmt(used),
                                limit: fmt(limit),
                            },
                        )}
                    </AlertDescription>
                </Alert>
            )}

            {p.total > 0 && p.eligible === 0 && (
                <Alert variant="destructive" data-testid="preflight-none">
                    <AlertCircle />
                    <AlertDescription>
                        {t('consent.preflight.noneEligible')}
                    </AlertDescription>
                </Alert>
            )}

            {p.category === 'marketing' && (unknown > 0 || includeUnknown) && (
                <UnknownConsent
                    count={unknown}
                    blocked={p.unknown_marketing === 'block'}
                    include={includeUnknown}
                    onInclude={onIncludeUnknown}
                    canManageSettings={canManageSettings}
                />
            )}

            {p.iys && p.iys.in_scope > 0 && (
                <IysBlock
                    iys={p.iys}
                    consentedOnly={consentedOnly}
                    onConsentedOnly={onConsentedOnly}
                    onGate={onGate}
                />
            )}

            {p.blocked_reasons.length > 0 && (
                <ReasonList
                    testId="preflight-blocked"
                    count={p.blocked}
                    title={t('consent.preflight.blocked', {
                        n: fmt(p.blocked),
                    })}
                    reasons={p.blocked_reasons}
                    icon={<ShieldBan className="size-4 text-destructive" />}
                />
            )}
            {p.warned_reasons.length > 0 && (
                <ReasonList
                    testId="preflight-warned"
                    count={p.warned}
                    title={t('consent.preflight.warned', {
                        n: fmt(p.warned),
                    })}
                    reasons={p.warned_reasons}
                    icon={<TriangleAlert className="size-4 text-amber-600" />}
                />
            )}

            {p.hard_blocked > 0 && (
                <p className="text-xs text-muted-foreground">
                    {t('consent.preflight.hardNote')}
                </p>
            )}
        </section>
    );
}

/**
 * Marketing goes to people with recorded consent; writing to those whose
 * consent is unknown too is a choice made here, knowing how many they are.
 */
function UnknownConsent({
    count,
    blocked,
    include,
    onInclude,
    canManageSettings,
}: {
    count: number;
    /** The company's consent settings rule it out. */
    blocked: boolean;
    include: boolean;
    onInclude?: (v: boolean) => void;
    canManageSettings: boolean;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    return (
        <div className="space-y-2" data-testid="preflight-unknown">
            <h4 id="preflight-unknown-title" className="text-sm font-medium">
                {t('consent.preflight.unknownChoice.title')}
            </h4>
            <RadioCards
                aria-labelledby="preflight-unknown-title"
                className="sm:grid-cols-2"
                value={include && !blocked ? 'include' : 'only'}
                onValueChange={(v) => onInclude?.(v === 'include')}
                disabled={!onInclude}
            >
                <RadioCard value="only" data-testid="consent-only">
                    <span className="block font-medium">
                        {t('consent.preflight.unknownChoice.only')}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                        {t('consent.preflight.unknownChoice.onlyHint')}
                    </span>
                </RadioCard>
                <RadioCard
                    value="include"
                    disabled={blocked || !onInclude}
                    data-testid="consent-include-unknown"
                    data-count={count}
                >
                    <span className="block font-medium">
                        {t('consent.preflight.unknownChoice.include', {
                            count,
                            n: fmt(count),
                        })}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                        {t('consent.preflight.unknownChoice.includeHint')}
                    </span>
                </RadioCard>
            </RadioCards>
            {blocked && (
                <p
                    className="text-xs text-muted-foreground"
                    data-testid="preflight-policy"
                >
                    {t('consent.preflight.unknownChoice.blocked')}{' '}
                    {canManageSettings && (
                        <Link
                            href="/settings/consent"
                            className="font-medium text-foreground underline underline-offset-2"
                        >
                            {t('consent.preflight.changePolicy')}
                        </Link>
                    )}
                </p>
            )}
        </div>
    );
}

function ReasonList({
    testId,
    count,
    title,
    reasons,
    icon,
}: {
    testId: string;
    count: number;
    title: string;
    reasons: Reason[];
    icon: React.ReactNode;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    return (
        <div className="space-y-2" data-testid={testId} data-count={count}>
            <h4 className="flex items-center gap-1.5 text-sm font-medium">
                {icon}
                {title}
            </h4>
            <ul className="space-y-2 text-sm">
                {sortReasons(reasons).map((r) => (
                    <li
                        key={r.reason}
                        data-testid={`preflight-reason-${r.reason}`}
                        data-count={r.count}
                        className="flex gap-3"
                    >
                        <span className="w-14 shrink-0 text-right font-medium tabular-nums">
                            {fmt(r.count)}
                        </span>
                        <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-1.5">
                                {t(`consent.reasons.${r.reason}`)}
                                {r.hard && (
                                    <Badge
                                        variant="outline"
                                        className="text-[10px]"
                                    >
                                        {t('consent.preflight.hard')}
                                    </Badge>
                                )}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                                {t(`consent.reasonHelp.${r.reason}`)}
                            </span>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function IysBlock({
    iys,
    consentedOnly,
    onConsentedOnly,
    onGate,
}: {
    iys: NonNullable<Preflight['iys']>;
    consentedOnly: boolean;
    onConsentedOnly?: (v: boolean) => void;
    onGate?: () => void;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    const gate = needsGate(iys, consentedOnly);
    return (
        <div
            className="space-y-2 rounded-md border p-3"
            data-testid="preflight-iys"
            data-required={iys.required}
            data-active={iys.extension_active}
        >
            <h4 className="text-sm font-medium">{t('iys.preflight.title')}</h4>
            <p className="text-sm">
                {t('iys.preflight.inScope', { n: fmt(iys.in_scope) })}{' '}
                {iys.unconsented > 0 &&
                    t('iys.preflight.unconsented', {
                        n: fmt(iys.unconsented),
                    })}
            </p>
            {iys.extension_active && (
                <p className="text-xs text-muted-foreground">
                    {t('iys.preflight.checked', {
                        ret: fmt(iys.ret),
                        unknown: fmt(iys.unknown),
                        unavailable: fmt(iys.unavailable),
                    })}
                </p>
            )}
            {iys.suggested && !iys.required && (
                <p className="text-xs text-muted-foreground">
                    {t('iys.preflight.suggested')}{' '}
                    <Link
                        href="/market/iys"
                        className="font-medium text-foreground underline underline-offset-2"
                    >
                        {t('iys.recommend.open')}
                    </Link>
                </p>
            )}
            {iys.template_findings && iys.template_findings.length > 0 && (
                <div className="text-xs">
                    <p className="text-muted-foreground">
                        {t('iys.preflight.findings')}
                    </p>
                    <ul className="list-disc pl-4">
                        {iys.template_findings.map((f) => (
                            <li key={f}>{t(`iys.templates.findings.${f}`)}</li>
                        ))}
                    </ul>
                </div>
            )}
            {onConsentedOnly && iys.unconsented > 0 && (
                <label className="flex items-start gap-2 text-sm">
                    <Checkbox
                        checked={consentedOnly}
                        onCheckedChange={(v) => onConsentedOnly(v === true)}
                        data-testid="preflight-consented-only"
                    />
                    <span>
                        <span className="block font-medium">
                            {t('iys.preflight.consentedOnly')}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                            {t('iys.preflight.consentedOnlyHint', {
                                n: fmt(iys.unconsented),
                            })}
                        </span>
                    </span>
                </label>
            )}
            {gate && (
                <Alert variant="destructive" data-testid="preflight-iys-gate">
                    <AlertCircle />
                    <AlertDescription className="space-y-2">
                        <p>{t('iys.preflight.gateNeeded')}</p>
                        {onGate && (
                            <Button type="button" size="sm" onClick={onGate}>
                                {t('iys.preflight.choose')}
                            </Button>
                        )}
                    </AlertDescription>
                </Alert>
            )}
        </div>
    );
}
