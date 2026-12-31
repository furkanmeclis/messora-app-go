'use client';

import { useId, useState, useTransition } from 'react';
import { ListChecks, SlidersHorizontal } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { SupportLocale } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import {
    saveFeedbackSettingsAction,
    saveQuestionSetAction,
} from '../../../support-actions';
import { SettingsSection } from '../../settings-section';
import { LanguageSwitch } from '../../settings/support/language-switch';

type Settings = Schemas['PlatformFeedbackSettings'];
type QuestionSet = Schemas['PlatformFeedbackQuestionSet'];

const SETS = ['module', 'periodic', 'general'] as const;

function Row({
    label,
    hint,
    checked,
    disabled,
    onChange,
    testId,
    inset = false,
}: {
    label: string;
    hint?: string;
    checked: boolean;
    disabled: boolean;
    onChange: (v: boolean) => void;
    testId: string;
    inset?: boolean;
}) {
    const id = useId();
    return (
        <div
            className={
                inset
                    ? 'flex items-start justify-between gap-4 pl-4'
                    : 'flex items-start justify-between gap-4'
            }
        >
            <div className="grid gap-0.5">
                <Label htmlFor={id}>{label}</Label>
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
            </div>
            <Switch
                id={id}
                checked={checked}
                disabled={disabled}
                onCheckedChange={onChange}
                data-testid={testId}
            />
        </div>
    );
}

/** Everything on its own switch, saved at once; all off at first. */
export function Switches({ settings }: { settings: Settings }) {
    const t = useT();
    const [v, setV] = useState(settings);
    const [pending, start] = useTransition();
    const save = (next: Settings) => {
        const before = v;
        setV(next);
        start(async () => {
            if (!notify(await saveFeedbackSettingsAction(next))) setV(before);
        });
    };
    return (
        <SettingsSection
            icon={<SlidersHorizontal />}
            title={t('feedback.admin.settings.title')}
            description={t('feedback.admin.settings.enabledHint')}
            data-testid="feedback-switches"
        >
            <div className="grid gap-5">
                <Row
                    label={t('feedback.admin.settings.enabled')}
                    checked={v.enabled}
                    disabled={pending}
                    onChange={(enabled) => save({ ...v, enabled })}
                    testId="feedback-switch-enabled"
                />
                {SETS.map((k) => (
                    <div key={k} className="grid gap-3 border-t pt-4">
                        <Row
                            label={t(`feedback.admin.settings.set.${k}`)}
                            hint={t(`feedback.admin.settings.setHint.${k}`)}
                            checked={v[k].enabled}
                            disabled={pending}
                            onChange={(enabled) =>
                                save({ ...v, [k]: { ...v[k], enabled } })
                            }
                            testId={`feedback-switch-${k}`}
                        />
                        <Row
                            inset
                            label={t('feedback.admin.settings.publish')}
                            checked={v[k].publish}
                            disabled={pending || !v[k].enabled}
                            onChange={(publish) =>
                                save({ ...v, [k]: { ...v[k], publish } })
                            }
                            testId={`feedback-switch-${k}-publish`}
                        />
                    </div>
                ))}
                <div className="border-t pt-4">
                    <Row
                        label={t('feedback.admin.settings.listing')}
                        hint={t('feedback.admin.settings.listingHint')}
                        checked={v.listing}
                        disabled={pending}
                        onChange={(listing) => save({ ...v, listing })}
                        testId="feedback-switch-listing"
                    />
                </div>
            </div>
        </SettingsSection>
    );
}

/** The texts of every question set, one language at a time. */
export function QuestionSets({ sets }: { sets: QuestionSet[] }) {
    const t = useT();
    const own = useLocale() as SupportLocale;
    const [language, setLanguage] = useState<SupportLocale>(own);
    return (
        <SettingsSection
            icon={<ListChecks />}
            title={t('feedback.admin.settings.questions')}
            description={t('feedback.admin.settings.questionsHint', {
                placeholder: '{module}',
            })}
        >
            <div className="grid gap-6">
                {sets.map((s) => (
                    <SetEditor
                        key={`${s.key}-${s.version}`}
                        set={s}
                        language={language}
                        onLanguage={setLanguage}
                    />
                ))}
            </div>
        </SettingsSection>
    );
}

function SetEditor({
    set,
    language,
    onLanguage,
}: {
    set: QuestionSet;
    language: SupportLocale;
    onLanguage: (l: SupportLocale) => void;
}) {
    const t = useT();
    const id = useId();
    const [texts, setTexts] = useState(set.texts);
    const [pending, start] = useTransition();
    const changed = JSON.stringify(texts) !== JSON.stringify(set.texts);
    const keys = Object.keys(set.texts[language] ?? {});
    const name = t(`feedback.admin.settings.set.${set.key}`);
    const save = () =>
        start(async () => {
            notify(
                await saveQuestionSetAction(set.key, {
                    base_version: set.version,
                    texts,
                }),
            );
        });
    return (
        <form
            className="grid gap-3 border-t pt-5 first:border-t-0 first:pt-0"
            onSubmit={(e) => {
                e.preventDefault();
                save();
            }}
            data-testid={`feedback-set-${set.key}`}
        >
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-medium">{name}</h3>
                <Badge variant="outline">
                    {t('feedback.admin.settings.version', {
                        version: set.version,
                    })}
                </Badge>
                <div className="ml-auto">
                    <LanguageSwitch
                        label={name}
                        value={language}
                        onValueChange={onLanguage}
                        filled={(l) =>
                            keys.every((k) => !!texts[l]?.[k]?.trim())
                        }
                    />
                </div>
            </div>
            {keys.map((k) => (
                <div key={k} className="grid gap-1.5">
                    <Label
                        htmlFor={`${id}-${k}`}
                        className="text-xs text-muted-foreground"
                    >
                        {t(
                            `feedback.admin.settings.question.${k}` as MessageKey,
                        )}
                    </Label>
                    <Textarea
                        id={`${id}-${k}`}
                        rows={2}
                        maxLength={500}
                        lang={language}
                        value={texts[language]?.[k] ?? ''}
                        onChange={(e) =>
                            setTexts({
                                ...texts,
                                [language]: {
                                    ...texts[language],
                                    [k]: e.target.value,
                                },
                            })
                        }
                    />
                </div>
            ))}
            <Button
                type="submit"
                size="sm"
                variant="outline"
                className="justify-self-end"
                disabled={pending || !changed}
            >
                {pending && <Spinner />}
                {t('feedback.admin.settings.save')}
            </Button>
        </form>
    );
}
