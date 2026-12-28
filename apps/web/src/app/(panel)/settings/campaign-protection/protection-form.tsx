'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/ui/number-field';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useNumbers, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { pct } from '../../campaigns/protection-text';
import {
    previewCampaignProtectionAction,
    saveCampaignProtectionAction,
} from '../actions';
import { Row, Section } from '../section';
import { PreviewCard, type Preview } from './preview';

type Settings = Schemas['CampaignProtectionSettings'];

/** Settings › Campaign protection: spam thresholds and attribution window. */
export function ProtectionForm({
    settings,
    readOnly,
    canPreview,
}: {
    settings: Settings;
    readOnly: boolean;
    canPreview: boolean;
}) {
    const t = useT();
    const numbers = useNumbers();
    const [saved, setSaved] = useState(settings);
    const [v, setV] = useState(settings);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();
    const dirty = JSON.stringify(v) !== JSON.stringify(saved);
    const save = () =>
        start(async () => {
            const r = await saveCampaignProtectionAction(v);
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setSaved(r.data);
                setV(r.data);
            }
        });
    // The latest preview and the settings it was made with.
    const [preview, setPreview] = useState<{
        of: string;
        data: Preview;
    } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [previewing, startPreview] = useTransition();
    const run = useCallback(
        (s: Settings) =>
            startPreview(async () => {
                const r = await previewCampaignProtectionAction(s);
                setError(r.ok ? null : r.message);
                setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
                if (r.ok) setPreview({ of: JSON.stringify(s), data: r.data });
            }),
        [],
    );
    useEffect(() => {
        if (canPreview) run(settings);
        // Once, with the saved settings; afterwards on the button.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const history = preview?.data.history;
    /** A value worked out from earlier campaigns; it only fills the field. */
    const suggestion = (
        k: 'ecosystem_rate_pct' | 'opt_out_rate_pct',
        value: number | null | undefined,
    ) =>
        value == null || value === v[k] ? null : (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {t('analytics.settings.suggestion', {
                    value: pct(numbers, value),
                })}
                {!readOnly && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setV((p) => ({ ...p, [k]: value }))}
                        data-testid={`suggestion-${k}`}
                    >
                        {t('analytics.settings.useSuggestion', {
                            value: pct(numbers, value),
                        })}
                    </Button>
                )}
            </p>
        );
    const toggle = (k: keyof Settings, label: string, disabled = false) => (
        <label className="flex items-center justify-between gap-4 text-sm">
            <span>{label}</span>
            <Switch
                checked={!disabled && v[k] === true}
                disabled={readOnly || disabled}
                onCheckedChange={(on) => setV((p) => ({ ...p, [k]: on }))}
                data-testid={`protection-${k}`}
            />
        </label>
    );
    const num = (
        k: keyof Settings,
        label: string,
        step = 1,
        after?: React.ReactNode,
    ) => (
        <Row label={label}>
            <NumberField
                step={step}
                className="w-40"
                value={v[k] as number}
                disabled={readOnly}
                aria-label={label}
                onValueChange={(x) => setV((p) => ({ ...p, [k]: x ?? 0 }))}
                data-testid={`protection-${k}`}
            />
            {errors[k] && (
                <p role="alert" className="text-sm text-destructive">
                    {errors[k]}
                </p>
            )}
            {after}
        </Row>
    );
    return (
        <div className="space-y-6">
            <Section
                title={t('analytics.settings.title')}
                description={t('analytics.settings.description')}
                readOnly={readOnly}
                dirty={dirty}
                saving={saving}
                onSave={save}
                onReset={() => {
                    setV(saved);
                    setErrors({});
                }}
            >
                {toggle('enabled', t('analytics.settings.enabled'))}
                <Separator />
                <Group
                    title={t('analytics.settings.dangerTitle')}
                    hint={t('analytics.settings.dangerHint')}
                >
                    {toggle(
                        'stop_on_131048',
                        t('analytics.settings.stop131048'),
                    )}
                    {toggle(
                        'stop_on_account_restriction',
                        t('analytics.settings.stopRestriction'),
                    )}
                    {toggle(
                        'stop_on_template_paused',
                        t('analytics.settings.templatePaused'),
                    )}
                    <Row label={t('analytics.settings.qualityStop')}>
                        <RadioCards
                            aria-label={t('analytics.settings.qualityStop')}
                            value={v.quality_stop}
                            onValueChange={(x) =>
                                setV((p) => ({
                                    ...p,
                                    quality_stop: x as Settings['quality_stop'],
                                }))
                            }
                            disabled={readOnly}
                            className="sm:grid-cols-3"
                        >
                            {(['red', 'yellow', 'off'] as const).map((k) => (
                                <RadioCard key={k} value={k}>
                                    {t(`analytics.settings.quality.${k}`)}
                                </RadioCard>
                            ))}
                        </RadioCards>
                    </Row>
                    {toggle(
                        'stop_on_quality_drop',
                        t('analytics.settings.qualityDrop'),
                        v.quality_stop === 'off',
                    )}
                    {num(
                        'opt_out_rate_pct',
                        t('analytics.settings.optOutRate'),
                        0.1,
                        suggestion(
                            'opt_out_rate_pct',
                            preview?.data.suggested_opt_out_pct,
                        ),
                    )}
                </Group>
                <Separator />
                <Group
                    title={t('analytics.settings.deferredTitle')}
                    hint={t('analytics.settings.deferredHint')}
                >
                    {num(
                        'ecosystem_rate_pct',
                        t('analytics.settings.ecosystemRate'),
                        0.1,
                        suggestion(
                            'ecosystem_rate_pct',
                            preview?.data.suggested_deferred_pct,
                        ),
                    )}
                    {toggle(
                        'stop_on_deferred',
                        t('analytics.settings.stopOnDeferred'),
                    )}
                </Group>
                {history && (
                    <p
                        className="rounded-lg bg-muted px-3 py-2 text-sm"
                        data-testid="protection-history"
                    >
                        {history.enough && history.totals
                            ? t('analytics.settings.history', {
                                  campaigns: history.campaigns,
                                  deferred: pct(
                                      numbers,
                                      history.totals.deferred.rate_pct,
                                  ),
                                  optOut: pct(
                                      numbers,
                                      history.totals.opted_out.rate_pct,
                                  ),
                              })
                            : t('analytics.health.noHistory', {
                                  needed: history.needed,
                                  campaigns: history.campaigns,
                              })}
                    </p>
                )}
                <Separator />
                <Group title={t('analytics.settings.countingTitle')}>
                    {num('window', t('analytics.settings.window'))}
                    {num('min_attempts', t('analytics.settings.minAttempts'))}
                </Group>
                <Separator />
                <Row
                    label={t('analytics.settings.attribution')}
                    hint={t('analytics.settings.attributionHint')}
                >
                    <NumberField
                        className="w-40"
                        min={1}
                        max={30}
                        value={v.attribution_days}
                        disabled={readOnly}
                        aria-label={t('analytics.settings.attribution')}
                        onValueChange={(x) =>
                            setV((p) => ({ ...p, attribution_days: x ?? 7 }))
                        }
                        data-testid="protection-attribution_days"
                    />
                </Row>
            </Section>
            {canPreview && (
                <PreviewCard
                    preview={preview?.data}
                    stale={!!preview && preview.of !== JSON.stringify(v)}
                    error={error}
                    pending={previewing}
                    onRun={() => run(v)}
                />
            )}
        </div>
    );
}

function Group({
    title,
    hint,
    children,
}: {
    title: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="space-y-4">
            <div>
                <h3 className="text-sm font-semibold">{title}</h3>
                {hint && (
                    <p className="text-sm text-muted-foreground">{hint}</p>
                )}
            </div>
            {children}
        </section>
    );
}
