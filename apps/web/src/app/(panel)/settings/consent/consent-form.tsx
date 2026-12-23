'use client';

import { useState, useTransition } from 'react';
import { ShieldBan } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { notify } from '@/components/notify';
import { useT } from '@/i18n/client';
import { cleanKeywords } from '@/lib/consent';
import type { Schemas } from '@/lib/types';
import { KeywordsInput } from '../../automations/inputs';
import { saveConsentSettingsAction } from '../actions';
import { Row, Section } from '../section';

type ConsentSettings = Schemas['ConsentSettings'];
type KeywordList = keyof ConsentSettings['keywords'];
type MessageField = 'stop_message' | 'resume_message';

const MAX_KEYWORDS = 50;

/** Copies one card's settings of `from` into `to`. */
type Part = (from: ConsentSettings, to: ConsentSettings) => ConsentSettings;

/** The cards in the order a customer lives them. */
const PARTS = {
    who: (from, to) => ({ ...to, unknown_marketing: from.unknown_marketing }),
    stop: (from, to) => ({
        ...to,
        keywords: {
            ...to.keywords,
            stop: cleanKeywords(from.keywords.stop),
            request: cleanKeywords(from.keywords.request),
        },
    }),
    back: (from, to) => ({
        ...to,
        keywords: {
            ...to.keywords,
            resume: cleanKeywords(from.keywords.resume),
        },
    }),
    reply: (from, to) => ({
        ...to,
        confirm: from.confirm,
        stop_message: from.stop_message,
        resume_message: from.resume_message,
    }),
} satisfies Record<string, Part>;

type Step = keyof typeof PARTS;

/**
 * Settings › Consent: who gets marketing, how a customer stops it, how they
 * come back, and what they are answered. Each card saves its own part.
 */
export function ConsentForm({
    settings,
    readOnly,
}: {
    settings: ConsentSettings;
    readOnly: boolean;
}) {
    const t = useT();
    const [saved, setSaved] = useState(settings);
    const [v, setV] = useState(settings);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();

    const card = (n: number, step: Step) => {
        const copy = PARTS[step];
        return {
            readOnly,
            saving,
            title: (
                <span className="flex items-center gap-2.5">
                    <span
                        aria-hidden
                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
                    >
                        {n}
                    </span>
                    {t(`consent.settings.steps.${step}.title`)}
                </span>
            ),
            description: t(`consent.settings.steps.${step}.description`),
            dirty:
                JSON.stringify(copy(v, saved)) !==
                JSON.stringify(copy(saved, saved)),
            onReset: () => {
                setV((p) => copy(saved, p));
                setErrors({});
            },
            onSave: () =>
                start(async () => {
                    const r = await saveConsentSettingsAction(copy(v, saved));
                    setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
                    if (notify(r)) {
                        setSaved(r.data);
                        setV((p) => copy(r.data, p));
                    }
                }),
        };
    };

    const setMessage = (f: MessageField, lang: 'tr' | 'en', text: string) =>
        setV((p) => ({ ...p, [f]: { ...p[f], [lang]: text } }));
    const fieldError = (f: string) =>
        errors[f] ? (
            <p
                id={`${f}-error`}
                role="alert"
                className="text-sm text-destructive"
            >
                {errors[f]}
            </p>
        ) : null;
    const keywords = (k: KeywordList) => (
        <KeywordsInput
            id={`consent-keywords-${k}`}
            label={t(`consent.settings.${k}`)}
            value={v.keywords[k]}
            onChange={(list) =>
                setV((p) => ({
                    ...p,
                    keywords: { ...p.keywords, [k]: list },
                }))
            }
            max={MAX_KEYWORDS}
            readOnly={readOnly}
            error={errors[`keywords.${k}`]}
            hint={t(`consent.settings.${k}Hint`)}
        />
    );

    return (
        <div className="space-y-6">
            <Section {...card(1, 'who')}>
                <Row
                    label={t('consent.settings.unknownTitle')}
                    hint={t('consent.settings.unknownDescription')}
                >
                    <RadioCards
                        aria-label={t('consent.settings.unknownTitle')}
                        value={v.unknown_marketing}
                        onValueChange={(x) =>
                            setV((p) => ({
                                ...p,
                                unknown_marketing:
                                    x as ConsentSettings['unknown_marketing'],
                            }))
                        }
                        disabled={readOnly}
                        className="sm:grid-cols-2"
                        data-testid="consent-unknown-policy"
                    >
                        {(['allow', 'block'] as const).map((k) => (
                            <RadioCard key={k} value={k}>
                                <span className="block font-medium">
                                    {t(`consent.settings.unknown.${k}`)}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {t(`consent.settings.unknown.${k}Hint`)}
                                </span>
                            </RadioCard>
                        ))}
                    </RadioCards>
                    {fieldError('unknown_marketing')}
                </Row>
                <Alert data-testid="consent-hard-blocks">
                    <ShieldBan />
                    <AlertTitle>{t('consent.settings.hardTitle')}</AlertTitle>
                    <AlertDescription>
                        {t('consent.settings.hardBody')}
                    </AlertDescription>
                </Alert>
            </Section>

            <Section {...card(2, 'stop')}>
                {keywords('stop')}
                {keywords('request')}
                <p className="text-xs text-muted-foreground">
                    {t('consent.settings.keywordsDescription')}
                </p>
            </Section>

            <Section {...card(3, 'back')}>{keywords('resume')}</Section>

            <Section {...card(4, 'reply')}>
                <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                        <label
                            htmlFor="consent-confirm"
                            className="text-sm font-medium"
                        >
                            {t('consent.settings.confirm')}
                        </label>
                        <p className="text-xs text-muted-foreground">
                            {t('consent.settings.confirmHint')}
                        </p>
                    </div>
                    <Switch
                        id="consent-confirm"
                        checked={v.confirm}
                        disabled={readOnly}
                        onCheckedChange={(confirm) =>
                            setV((p) => ({ ...p, confirm }))
                        }
                    />
                </div>
                {v.confirm ? (
                    <div className="grid gap-5 sm:grid-cols-2">
                        {(['stop_message', 'resume_message'] as const).map(
                            (f) => (
                                <fieldset key={f} className="space-y-3">
                                    <legend className="text-sm font-medium">
                                        {t(
                                            f === 'stop_message'
                                                ? 'consent.settings.stopMessage'
                                                : 'consent.settings.resumeMessage',
                                        )}
                                    </legend>
                                    {(['tr', 'en'] as const).map((lang) => (
                                        <div key={lang} className="space-y-1.5">
                                            <label
                                                htmlFor={`${f}-${lang}`}
                                                className="text-xs text-muted-foreground"
                                            >
                                                {t(`consent.settings.${lang}`)}
                                            </label>
                                            <Textarea
                                                id={`${f}-${lang}`}
                                                rows={3}
                                                maxLength={1024}
                                                value={v[f][lang]}
                                                disabled={readOnly}
                                                aria-invalid={
                                                    errors[f] ? true : undefined
                                                }
                                                aria-describedby={
                                                    errors[f]
                                                        ? `${f}-error`
                                                        : undefined
                                                }
                                                onChange={(e) =>
                                                    setMessage(
                                                        f,
                                                        lang,
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                    ))}
                                    {fieldError(f)}
                                </fieldset>
                            ),
                        )}
                    </div>
                ) : (
                    (['stop_message', 'resume_message'] as const).map((f) => (
                        <div key={f} className="empty:hidden">
                            {fieldError(f)}
                        </div>
                    ))
                )}
            </Section>
        </div>
    );
}
