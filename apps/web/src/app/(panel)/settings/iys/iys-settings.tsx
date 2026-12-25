'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
    CircleCheck,
    CircleDashed,
    Copy,
    Loader2,
    PlugZap,
} from 'lucide-react';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import { useFormatDateTime } from '@/components/display-preferences';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Separator } from '@/components/ui/separator';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { TURKISH_STOP_PHRASES } from '@/lib/iys';
import type { Schemas } from '@/lib/types';
import { Row, Section } from '../section';
import {
    addTurkishPhrasesAction,
    saveIysSettingsAction,
    testIysConnectionAction,
} from './actions';

type Settings = Schemas['IysSettings'];
type Input = Schemas['IysSettingsInput'];
type ProviderKey = Input['provider'];

type Form = {
    provider: ProviderKey | '';
    iys_code: string;
    brand_code: string;
    sender_kind: Settings['sender_kind'];
    trade_name: string;
    mersis: string;
    sole_trader_name: string;
    sole_trader_id: string;
    recipient_type: Settings['recipient_type'];
    report_mode: Settings['report_mode'];
    notify_user_ids: string[];
    credentials: Record<string, string>;
    clear_credentials: boolean;
};

function formOf(s: Settings): Form {
    return {
        provider: s.provider ?? '',
        iys_code: s.iys_code ?? '',
        brand_code: s.brand_code ?? '',
        sender_kind: s.sender_kind,
        trade_name: s.trade_name ?? '',
        mersis: s.mersis ?? '',
        sole_trader_name: s.sole_trader_name ?? '',
        sole_trader_id: '',
        recipient_type: s.recipient_type,
        report_mode: s.report_mode,
        notify_user_ids: s.notify_user_ids,
        credentials: {},
        clear_credentials: false,
    };
}

/** The request: unchanged secrets are left out (the API keeps them). */
function inputOf(f: Form): Input {
    const creds = Object.fromEntries(
        Object.entries(f.credentials).filter(([, v]) => v.trim() !== ''),
    );
    return {
        provider: f.provider as ProviderKey,
        iys_code: f.iys_code.trim(),
        brand_code: f.brand_code.trim(),
        sender_kind: f.sender_kind,
        trade_name: f.trade_name.trim(),
        mersis: f.mersis.trim(),
        sole_trader_name: f.sole_trader_name.trim(),
        ...(f.sole_trader_id.trim()
            ? { sole_trader_id: f.sole_trader_id.trim() }
            : {}),
        recipient_type: f.recipient_type,
        report_mode: f.report_mode,
        notify_user_ids: f.notify_user_ids,
        ...(Object.keys(creds).length > 0 ? { credentials: creds } : {}),
        ...(f.clear_credentials ? { clear_credentials: true } : {}),
    };
}

/** Settings › İYS: integrator, codes, sender, reports and who is told. */
export function IysSettingsForm({
    settings,
    members,
    stopWords,
    readOnly,
    canConsentSettings,
}: {
    settings: Settings;
    members: { id: string; name: string }[];
    /** The workspace's stop words (null: not readable). */
    stopWords: string[] | null;
    readOnly: boolean;
    canConsentSettings: boolean;
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [saved, setSaved] = useState(settings);
    const [f, setF] = useState(() => formOf(settings));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();
    const [testing, startTest] = useTransition();
    const [words, setWords] = useState(stopWords);
    const dirty = JSON.stringify(f) !== JSON.stringify(formOf(saved));
    const provider = saved.providers.find((p) => p.key === f.provider);
    const set = <K extends keyof Form>(k: K, v: Form[K]) =>
        setF((p) => ({ ...p, [k]: v }));
    const err = (k: string) =>
        errors[k] ? (
            <p role="alert" className="text-sm text-destructive">
                {errors[k]}
            </p>
        ) : null;
    const missingPhrases = words
        ? TURKISH_STOP_PHRASES.filter(
              (p) =>
                  !words.some(
                      (w) =>
                          w.toLocaleLowerCase('tr') ===
                          p.toLocaleLowerCase('tr'),
                  ),
          )
        : [];

    const save = () =>
        start(async () => {
            if (!f.provider) {
                setErrors({ provider: t('iys.settings.provider') });
                return;
            }
            const r = await saveIysSettingsAction(inputOf(f));
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setSaved(r.data);
                setF(formOf(r.data));
            }
        });
    const test = () =>
        startTest(async () => {
            const r = await testIysConnectionAction();
            if (!r.ok) {
                notify(r);
                return;
            }
            if (r.data.ok) {
                toast.success(t('iys.settings.testOk'));
                setSaved((s) => ({
                    ...s,
                    configured: true,
                    verified_at: new Date().toISOString(),
                }));
            } else {
                const key = `iys.settings.testErrors.${r.data.error_code}`;
                const text = t(key as MessageKey);
                toast.error(
                    t('iys.settings.testFailed', {
                        message:
                            text === key
                                ? t('iys.settings.testErrors.other')
                                : text,
                    }),
                );
            }
        });
    const addPhrases = () =>
        start(async () => {
            const r = await addTurkishPhrasesAction();
            if (notify(r)) setWords(r.data.keywords.stop);
        });

    return (
        <Section
            title={t('iys.settings.title')}
            description={t('iys.settings.description')}
            readOnly={readOnly}
            dirty={dirty}
            saving={saving}
            onSave={save}
            onReset={() => {
                setF(formOf(saved));
                setErrors({});
            }}
        >
            <div
                className="flex flex-wrap items-center justify-between gap-3"
                data-testid="iys-connection"
                data-configured={saved.configured}
            >
                <p className="flex items-center gap-1.5 text-sm">
                    {saved.verified_at ? (
                        <>
                            <CircleCheck className="size-4 text-success" />
                            {t('iys.settings.verified', {
                                date: formatDateTime(saved.verified_at),
                            })}
                        </>
                    ) : (
                        <>
                            <CircleDashed className="size-4 text-muted-foreground" />
                            {t('iys.settings.notVerified')}
                        </>
                    )}
                </p>
                {!readOnly && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={test}
                        disabled={testing || dirty || !saved.provider}
                    >
                        {testing ? (
                            <Loader2 className="animate-spin" />
                        ) : (
                            <PlugZap />
                        )}
                        {t('iys.settings.test')}
                    </Button>
                )}
            </div>

            <Row label={t('iys.settings.provider')}>
                <RadioCards
                    aria-label={t('iys.settings.provider')}
                    value={f.provider}
                    onValueChange={(v) =>
                        setF((p) => ({
                            ...p,
                            provider: v as ProviderKey,
                            credentials: {},
                        }))
                    }
                    disabled={readOnly}
                    className="sm:grid-cols-3"
                    data-testid="iys-provider"
                >
                    {saved.providers.map((p) => (
                        <RadioCard key={p.key} value={p.key}>
                            <span className="block font-medium">
                                {t(`iys.settings.providers.${p.key}`)}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                                {t(`iys.settings.providerHints.${p.key}`)}
                            </span>
                        </RadioCard>
                    ))}
                </RadioCards>
                {err('provider')}
            </Row>

            {provider && (
                <Row
                    label={t('iys.settings.credentials')}
                    hint={
                        saved.credentials.set && saved.provider === provider.key
                            ? saved.credentials.hint
                                ? t('iys.settings.credentialsSet', {
                                      hint: saved.credentials.hint,
                                  })
                                : t('iys.settings.credentialsSetNoHint')
                            : undefined
                    }
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        {provider.fields.map((field) => (
                            <label key={field.key} className="space-y-1.5">
                                <span className="text-xs text-muted-foreground">
                                    {t(field.label as MessageKey)}
                                </span>
                                <Input
                                    type={field.secret ? 'password' : 'text'}
                                    autoComplete="off"
                                    value={f.credentials[field.key] ?? ''}
                                    disabled={readOnly}
                                    onChange={(e) =>
                                        set('credentials', {
                                            ...f.credentials,
                                            [field.key]: e.target.value,
                                        })
                                    }
                                />
                                {err(`credentials.${field.key}`)}
                            </label>
                        ))}
                    </div>
                    {saved.credentials.set && !readOnly && (
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={f.clear_credentials}
                                onCheckedChange={(v) =>
                                    set('clear_credentials', v === true)
                                }
                            />
                            {t('iys.settings.clearCredentials')}
                        </label>
                    )}
                </Row>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
                <Row label={t('iys.settings.iysCode')} htmlFor="iys-code">
                    <Input
                        id="iys-code"
                        inputMode="numeric"
                        value={f.iys_code}
                        disabled={readOnly}
                        onChange={(e) => set('iys_code', e.target.value)}
                    />
                    {err('iys_code')}
                </Row>
                <Row label={t('iys.settings.brandCode')} htmlFor="iys-brand">
                    <Input
                        id="iys-brand"
                        inputMode="numeric"
                        value={f.brand_code}
                        disabled={readOnly}
                        onChange={(e) => set('brand_code', e.target.value)}
                    />
                    {err('brand_code')}
                </Row>
            </div>

            {saved.webhook_url && saved.provider === 'netgsm' && (
                <Row
                    label={t('iys.settings.webhook')}
                    hint={t('iys.settings.webhookHint')}
                >
                    <div className="flex gap-2">
                        <Input readOnly value={saved.webhook_url} />
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label={t('iys.settings.copy')}
                            onClick={() =>
                                navigator.clipboard
                                    .writeText(saved.webhook_url ?? '')
                                    .then(() =>
                                        toast.success(t('iys.settings.copied')),
                                    )
                            }
                        >
                            <Copy />
                        </Button>
                    </div>
                </Row>
            )}

            <Separator />

            <Row label={t('iys.settings.sender')}>
                <RadioCards
                    aria-label={t('iys.settings.sender')}
                    value={f.sender_kind}
                    onValueChange={(v) =>
                        set('sender_kind', v as Form['sender_kind'])
                    }
                    disabled={readOnly}
                    className="sm:grid-cols-2"
                >
                    {(['company', 'sole_trader'] as const).map((k) => (
                        <RadioCard key={k} value={k}>
                            <span className="block font-medium">
                                {t(`iys.settings.senderKinds.${k}`)}
                            </span>
                        </RadioCard>
                    ))}
                </RadioCards>
            </Row>
            {f.sender_kind === 'company' ? (
                <div className="grid gap-5 sm:grid-cols-2">
                    <Row label={t('iys.settings.tradeName')} htmlFor="iys-tn">
                        <Input
                            id="iys-tn"
                            maxLength={200}
                            value={f.trade_name}
                            disabled={readOnly}
                            onChange={(e) => set('trade_name', e.target.value)}
                        />
                        {err('trade_name')}
                    </Row>
                    <Row label={t('iys.settings.mersis')} htmlFor="iys-mersis">
                        <Input
                            id="iys-mersis"
                            inputMode="numeric"
                            maxLength={16}
                            value={f.mersis}
                            disabled={readOnly}
                            onChange={(e) => set('mersis', e.target.value)}
                        />
                        {err('mersis')}
                    </Row>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                    <Row
                        label={t('iys.settings.soleTraderName')}
                        htmlFor="iys-stn"
                    >
                        <Input
                            id="iys-stn"
                            maxLength={120}
                            value={f.sole_trader_name}
                            disabled={readOnly}
                            onChange={(e) =>
                                set('sole_trader_name', e.target.value)
                            }
                        />
                        {err('sole_trader_name')}
                    </Row>
                    <Row
                        label={t('iys.settings.soleTraderId')}
                        htmlFor="iys-sti"
                        hint={
                            saved.sole_trader_id_set
                                ? t('iys.settings.soleTraderIdSet')
                                : undefined
                        }
                    >
                        <Input
                            id="iys-sti"
                            inputMode="numeric"
                            maxLength={11}
                            autoComplete="off"
                            value={f.sole_trader_id}
                            disabled={readOnly}
                            onChange={(e) =>
                                set('sole_trader_id', e.target.value)
                            }
                        />
                        {err('sole_trader_id')}
                    </Row>
                </div>
            )}

            <Row label={t('iys.settings.recipientType')}>
                <RadioCards
                    aria-label={t('iys.settings.recipientType')}
                    value={f.recipient_type}
                    onValueChange={(v) =>
                        set('recipient_type', v as Form['recipient_type'])
                    }
                    disabled={readOnly}
                    className="sm:grid-cols-2"
                >
                    {(['BIREYSEL', 'TACIR'] as const).map((k) => (
                        <RadioCard key={k} value={k}>
                            <span className="block font-medium">
                                {t(`iys.settings.recipientTypes.${k}`)}
                            </span>
                        </RadioCard>
                    ))}
                </RadioCards>
            </Row>

            <Separator />

            <Row label={t('iys.settings.reportMode')}>
                <RadioCards
                    aria-label={t('iys.settings.reportMode')}
                    value={f.report_mode}
                    onValueChange={(v) =>
                        set('report_mode', v as Form['report_mode'])
                    }
                    disabled={readOnly}
                    className="sm:grid-cols-3"
                    data-testid="iys-report-mode"
                >
                    {(['approval', 'automatic', 'off'] as const).map((k) => (
                        <RadioCard key={k} value={k}>
                            <span className="block font-medium">
                                {t(`iys.settings.reportModes.${k}`)}
                            </span>
                            <span className="block text-xs text-muted-foreground">
                                {t(`iys.settings.reportModeHints.${k}`)}
                            </span>
                        </RadioCard>
                    ))}
                </RadioCards>
            </Row>

            {members.length > 0 && (
                <Row
                    label={t('iys.settings.notify')}
                    hint={t('iys.settings.notifyHint')}
                >
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {members.map((m) => (
                            <label
                                key={m.id}
                                className="flex items-center gap-2 text-sm"
                            >
                                <Checkbox
                                    checked={f.notify_user_ids.includes(m.id)}
                                    disabled={readOnly}
                                    onCheckedChange={(v) =>
                                        set(
                                            'notify_user_ids',
                                            v === true
                                                ? [...f.notify_user_ids, m.id]
                                                : f.notify_user_ids.filter(
                                                      (x) => x !== m.id,
                                                  ),
                                        )
                                    }
                                />
                                {m.name}
                            </label>
                        ))}
                    </div>
                    {err('notify_user_ids')}
                </Row>
            )}

            {words && (
                <>
                    <Separator />
                    <Row
                        label={t('iys.settings.keywords')}
                        hint={t('iys.settings.keywordsBody')}
                    >
                        <p className="text-sm">{words.join(', ') || '—'}</p>
                        <div className="flex flex-wrap gap-2">
                            {canConsentSettings &&
                                missingPhrases.length > 0 && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={addPhrases}
                                        disabled={saving}
                                    >
                                        {t('iys.settings.addPhrases')} (
                                        {missingPhrases.join(', ')})
                                    </Button>
                                )}
                            <Button asChild size="sm" variant="ghost">
                                <Link href="/settings/consent">
                                    {t('iys.settings.openConsent')}
                                </Link>
                            </Button>
                        </div>
                    </Row>
                </>
            )}
        </Section>
    );
}
