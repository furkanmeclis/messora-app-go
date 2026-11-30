'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { notify } from '@/components/notify';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { saveTemplateDefaultsAction } from '../actions';
import { Row, Section } from '../section';
import { LIMITS, TEMPLATE_LANGUAGES } from '../../templates/new/draft';

type Defaults = Schemas['TemplateDefaults'];

const LANGUAGE = /^[a-z]{2,3}(_[A-Z]{2})?$/;

/** Settings › Template defaults: language, category and footer. */
export function TemplateDefaultsForm({
    defaults,
    readOnly,
    canCreate,
}: {
    defaults: Defaults;
    readOnly: boolean;
    canCreate: boolean;
}) {
    const t = useT();
    const [saved, setSaved] = useState(defaults);
    const [v, setV] = useState(defaults);
    const [saving, start] = useTransition();
    const dirty = JSON.stringify(v) !== JSON.stringify(saved);
    const badLanguage = !LANGUAGE.test(v.language.trim());
    const footerLength = [...v.footer].length;
    const save = () => {
        if (badLanguage) return;
        start(async () => {
            const r = await saveTemplateDefaultsAction({
                ...v,
                language: v.language.trim(),
            });
            if (notify(r)) {
                setSaved(r.data);
                setV(r.data);
            }
        });
    };
    return (
        <Section
            title={t('templates.defaults.title')}
            description={t('templates.defaults.description')}
            readOnly={readOnly}
            dirty={dirty}
            saving={saving}
            onSave={save}
            onReset={() => setV(saved)}
        >
            <Row
                label={t('templates.defaults.language')}
                htmlFor="template-defaults-language"
                hint={t('templates.defaults.languageHint')}
            >
                <Input
                    id="template-defaults-language"
                    className="w-40"
                    value={v.language}
                    list="template-defaults-languages"
                    maxLength={15}
                    autoComplete="off"
                    disabled={readOnly}
                    aria-invalid={badLanguage || undefined}
                    aria-describedby={
                        badLanguage
                            ? 'template-defaults-language-error'
                            : undefined
                    }
                    onChange={(e) =>
                        setV((p) => ({ ...p, language: e.target.value }))
                    }
                />
                <datalist id="template-defaults-languages">
                    {TEMPLATE_LANGUAGES.map((l) => (
                        <option key={l} value={l} />
                    ))}
                </datalist>
                {badLanguage && (
                    <p
                        id="template-defaults-language-error"
                        role="alert"
                        className="text-sm text-destructive"
                    >
                        {t('templates.defaults.invalidLanguage')}
                    </p>
                )}
            </Row>
            <Row
                label={t('templates.defaults.category')}
                hint={t('templates.defaults.categoryHint')}
            >
                <RadioCards
                    aria-label={t('templates.defaults.category')}
                    value={v.category}
                    onValueChange={(x) =>
                        setV((p) => ({
                            ...p,
                            category: x as Defaults['category'],
                        }))
                    }
                    disabled={readOnly}
                    className="sm:grid-cols-2"
                >
                    {(['MARKETING', 'UTILITY'] as const).map((c) => (
                        <RadioCard
                            key={c}
                            value={c}
                            data-testid={`template-defaults-${c}`}
                        >
                            {t(`templates.categories.${c}`)}
                        </RadioCard>
                    ))}
                </RadioCards>
            </Row>
            <Row
                label={t('templates.defaults.footer')}
                htmlFor="template-defaults-footer"
                hint={t('templates.defaults.footerHint')}
                badge={
                    <span
                        className={cn(
                            'ml-auto text-xs text-muted-foreground tabular-nums',
                            footerLength > LIMITS.footer &&
                                'font-medium text-destructive',
                        )}
                    >
                        {footerLength}/{LIMITS.footer}
                    </span>
                }
            >
                <Input
                    id="template-defaults-footer"
                    value={v.footer}
                    maxLength={LIMITS.footer}
                    disabled={readOnly}
                    placeholder={t('templates.defaults.footerPlaceholder')}
                    onChange={(e) =>
                        setV((p) => ({ ...p, footer: e.target.value }))
                    }
                />
            </Row>
            {canCreate && (
                <p className="border-t pt-3 text-sm">
                    <Link
                        href="/templates/new"
                        className="text-primary underline-offset-4 hover:underline"
                    >
                        {t('templates.defaults.openBuilder')}
                    </Link>
                </p>
            )}
        </Section>
    );
}
