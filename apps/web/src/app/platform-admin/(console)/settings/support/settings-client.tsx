'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { RichTextEditor } from '@/components/editor';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Segmented } from '@/components/ui/segmented';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import { localeNames } from '@/i18n/config';
import {
    categoryLabels,
    PRIORITIES,
    SUPPORT_LOCALES,
    type SupportLocale,
} from '@/lib/support';
import type { Schemas } from '@/lib/types';
import {
    createCannedAction,
    deleteCannedAction,
    saveSupportSettingsAction,
    updateCannedAction,
} from '../../../support-actions';
import { LanguageSwitch } from './language-switch';

type Settings = Schemas['SupportSettings'];

function Section({
    title,
    hint,
    children,
}: {
    title: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="grid gap-3">
            <div>
                <h2 className="text-sm font-medium">{title}</h2>
                {hint && (
                    <p className="text-xs text-muted-foreground">{hint}</p>
                )}
            </div>
            {children}
        </section>
    );
}

/** An optional number of hours; empty keeps the priority's target. */
function Hours({
    value,
    max,
    label,
    onChange,
}: {
    value: number | null;
    max: number;
    label: string;
    onChange: (v: number | null) => void;
}) {
    return (
        <Input
            inputMode="numeric"
            value={value ?? ''}
            placeholder="—"
            aria-label={label}
            className="tabular-nums"
            onChange={(e) => {
                const n = Number(e.target.value.replace(/\D/g, ''));
                onChange(n > 0 ? Math.min(max, n) : null);
            }}
        />
    );
}

export function SupportSettingsForm({ settings }: { settings: Settings }) {
    const t = useT();
    const router = useRouter();
    const [s, setS] = useState<Settings>(settings);
    const [types, setTypes] = useState(
        settings.attachments.allowed_types.join('\n'),
    );
    const [recipients, setRecipients] = useState(
        settings.notify.recipients.join('\n'),
    );
    const [locale, setLocale] = useState<SupportLocale>(useLocale());
    const [pending, start] = useTransition();
    const lines = (v: string) =>
        v
            .split(/[\n,]/)
            .map((x) => x.trim())
            .filter(Boolean);
    const setCat = (i: number, change: Partial<Schemas['SupportCategory']>) =>
        setS((p) => ({
            ...p,
            categories: p.categories.map((c, j) =>
                j === i ? { ...c, ...change } : c,
            ),
        }));
    const save = () =>
        start(async () => {
            const r = await saveSupportSettingsAction({
                ...s,
                // Inbound e-mail and the signature have their own forms.
                inbound: settings.inbound,
                signature: settings.signature,
                attachments: { ...s.attachments, allowed_types: lines(types) },
                notify: { ...s.notify, recipients: lines(recipients) },
            });
            if (notify(r)) {
                setS(r.data);
                router.refresh();
            }
        });
    return (
        <div
            className="grid gap-6 rounded-xl border bg-card p-5"
            data-testid="support-settings"
        >
            <Section
                title={t('support.admin.settings.categories')}
                hint={t('support.admin.settings.catHint')}
            >
                <LanguageSwitch
                    value={locale}
                    onValueChange={setLocale}
                    filled={(l) =>
                        s.categories.every((c) => !!categoryLabels(c)[l])
                    }
                    label={t('support.admin.settings.labelLanguage')}
                    testId="category-language"
                />
                <div className="grid gap-2 overflow-x-auto">
                    <div className="grid min-w-[27rem] grid-cols-[6rem_minmax(7rem,1fr)_4.5rem_4.5rem_2.5rem] gap-2 text-xs text-muted-foreground">
                        <span>{t('support.admin.settings.key')}</span>
                        <span>
                            {t('support.admin.settings.label')} (
                            {localeNames[locale]})
                        </span>
                        <span>{t('support.admin.settings.catResolution')}</span>
                        <span>{t('support.admin.settings.catAlert')}</span>
                        <span>{t('support.admin.settings.active')}</span>
                    </div>
                    {s.categories.map((c, i) => (
                        <div
                            key={i}
                            className="grid min-w-[27rem] grid-cols-[6rem_minmax(7rem,1fr)_4.5rem_4.5rem_2.5rem] items-center gap-2"
                            data-testid={`support-category-${c.key}`}
                        >
                            <Input
                                value={c.key}
                                className="font-mono"
                                aria-label={t('support.admin.settings.key')}
                                onChange={(e) =>
                                    setCat(i, {
                                        key: e.target.value.toLowerCase(),
                                    })
                                }
                            />
                            <Input
                                value={categoryLabels(c)[locale] ?? ''}
                                maxLength={60}
                                required={locale === 'tr' || locale === 'en'}
                                // What is shown while this language is empty.
                                placeholder={c.label_en || c.label_tr}
                                aria-label={`${t('support.admin.settings.label')} (${localeNames[locale]})`}
                                onChange={(e) =>
                                    setCat(i, {
                                        [`label_${locale}`]: e.target.value,
                                    })
                                }
                            />
                            <Hours
                                max={8760}
                                value={c.resolution_hours ?? null}
                                label={`${c.key} ${t('support.admin.settings.catResolution')}`}
                                onChange={(v) =>
                                    setCat(i, { resolution_hours: v })
                                }
                            />
                            <Hours
                                max={720}
                                value={c.alert_before_hours ?? null}
                                label={`${c.key} ${t('support.admin.settings.catAlert')}`}
                                onChange={(v) =>
                                    setCat(i, { alert_before_hours: v })
                                }
                            />
                            <Checkbox
                                checked={c.active}
                                aria-label={t('support.admin.settings.active')}
                                onCheckedChange={(v) =>
                                    setCat(i, { active: v === true })
                                }
                            />
                        </div>
                    ))}
                    <div>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                setS((p) => ({
                                    ...p,
                                    categories: [
                                        ...p.categories,
                                        {
                                            key: '',
                                            label_tr: '',
                                            label_en: '',
                                            active: true,
                                        },
                                    ],
                                }))
                            }
                        >
                            <Plus />
                            {t('support.admin.settings.addCategory')}
                        </Button>
                    </div>
                </div>
            </Section>
            <Section title={t('support.admin.settings.sla')}>
                <div className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2 text-sm">
                    <span />
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.settings.firstResponse')}
                    </span>
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.settings.resolution')}
                    </span>
                    {PRIORITIES.map((p) => (
                        <div key={p} className="contents">
                            <span>{t(`support.priority.${p}`)}</span>
                            <NumberField
                                min={1}
                                max={720}
                                value={s.sla[p].first_response_hours}
                                aria-label={`${t(`support.priority.${p}`)} ${t('support.admin.settings.firstResponse')}`}
                                onValueChange={(v) =>
                                    setS((x) => ({
                                        ...x,
                                        sla: {
                                            ...x.sla,
                                            [p]: {
                                                ...x.sla[p],
                                                first_response_hours: v ?? 1,
                                            },
                                        },
                                    }))
                                }
                            />
                            <NumberField
                                min={1}
                                max={4320}
                                value={s.sla[p].resolution_hours}
                                aria-label={`${t(`support.priority.${p}`)} ${t('support.admin.settings.resolution')}`}
                                onValueChange={(v) =>
                                    setS((x) => ({
                                        ...x,
                                        sla: {
                                            ...x.sla,
                                            [p]: {
                                                ...x.sla[p],
                                                resolution_hours: v ?? 1,
                                            },
                                        },
                                    }))
                                }
                            />
                        </div>
                    ))}
                </div>
            </Section>
            <Section
                title={t('support.admin.settings.autoClose')}
                hint={t('support.admin.settings.autoCloseHint')}
            >
                <NumberField
                    min={0}
                    max={90}
                    value={s.auto_close_days}
                    className="w-28"
                    onValueChange={(v) =>
                        setS((x) => ({ ...x, auto_close_days: v ?? 0 }))
                    }
                />
            </Section>
            <Section title={t('support.admin.settings.attachments')}>
                <div className="flex flex-wrap gap-4">
                    <Label className="grid gap-1 font-normal">
                        <span className="text-xs text-muted-foreground">
                            {t('support.admin.settings.maxMb')}
                        </span>
                        <NumberField
                            min={1}
                            max={25}
                            value={Math.round(
                                s.attachments.max_bytes / 1024 / 1024,
                            )}
                            className="w-28"
                            onValueChange={(v) =>
                                setS((x) => ({
                                    ...x,
                                    attachments: {
                                        ...x.attachments,
                                        max_bytes: (v ?? 10) * 1024 * 1024,
                                    },
                                }))
                            }
                        />
                    </Label>
                    <Label className="grid gap-1 font-normal">
                        <span className="text-xs text-muted-foreground">
                            {t('support.admin.settings.maxFiles')}
                        </span>
                        <NumberField
                            min={1}
                            max={10}
                            value={s.attachments.max_files}
                            className="w-28"
                            onValueChange={(v) =>
                                setS((x) => ({
                                    ...x,
                                    attachments: {
                                        ...x.attachments,
                                        max_files: v ?? 5,
                                    },
                                }))
                            }
                        />
                    </Label>
                </div>
                <Label className="grid gap-1 font-normal">
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.settings.types')}
                    </span>
                    <Textarea
                        value={types}
                        rows={4}
                        className="font-mono text-xs"
                        onChange={(e) => setTypes(e.target.value)}
                    />
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.settings.typesHint')}
                    </span>
                </Label>
            </Section>
            <Section title={t('support.admin.settings.notify')}>
                <Segmented
                    value={s.notify.new_tickets}
                    onValueChange={(v) =>
                        setS((x) => ({
                            ...x,
                            notify: { ...x.notify, new_tickets: v },
                        }))
                    }
                    options={(['all', 'high', 'none'] as const).map((k) => ({
                        value: k,
                        label: t(`support.admin.settings.newTickets.${k}`),
                    }))}
                />
                <Label className="grid gap-1 font-normal">
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.settings.recipients')}
                    </span>
                    <Textarea
                        value={recipients}
                        rows={3}
                        className="font-mono text-xs"
                        onChange={(e) => setRecipients(e.target.value)}
                    />
                    <span className="text-xs text-muted-foreground">
                        {t('support.admin.settings.recipientsHint')}
                    </span>
                </Label>
            </Section>
            <div>
                <Button
                    onClick={save}
                    disabled={pending}
                    data-testid="support-settings-save"
                >
                    {pending ? <Spinner /> : <Save />}
                    {t('support.admin.settings.save')}
                </Button>
            </div>
        </div>
    );
}

/** The support team's canned responses. */
export function CannedResponses({
    canned,
}: {
    canned: Schemas['CannedResponse'][];
}) {
    const t = useT();
    return (
        <div
            className="grid gap-4 rounded-xl border bg-card p-5"
            data-testid="canned-responses"
        >
            <h2 className="text-sm font-medium">
                {t('support.admin.settings.canned.title')}
            </h2>
            {canned.length === 0 && (
                <p className="text-sm text-muted-foreground">
                    {t('support.admin.settings.canned.empty')}
                </p>
            )}
            {canned.map((c) => (
                <CannedForm key={c.id} canned={c} />
            ))}
            <CannedForm />
        </div>
    );
}

function CannedForm({ canned }: { canned?: Schemas['CannedResponse'] }) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [title, setTitle] = useState(canned?.title ?? '');
    const [body, setBody] = useState(canned?.body ?? '');
    const [locale, setLocale] = useState<SupportLocale | 'any'>(
        canned?.locale ?? 'any',
    );
    const [pending, start] = useTransition();
    const save = () =>
        start(async () => {
            const r = canned
                ? await updateCannedAction(canned.id, { title, body, locale })
                : await createCannedAction({ title, body, locale });
            if (notify(r)) {
                if (!canned) {
                    setTitle('');
                    setBody('');
                }
                router.refresh();
            }
        });
    const remove = async () => {
        if (
            !canned ||
            !(await ask({
                title: t('support.admin.settings.canned.delete'),
                destructive: true,
            }))
        )
            return;
        start(async () => {
            if (notify(await deleteCannedAction(canned.id))) router.refresh();
        });
    };
    return (
        <div className="grid gap-2 rounded-lg border p-3">
            <div className="flex gap-2">
                <Input
                    value={title}
                    maxLength={120}
                    placeholder={t('support.admin.settings.canned.name')}
                    aria-label={t('support.admin.settings.canned.name')}
                    onChange={(e) => setTitle(e.target.value)}
                />
                <Select
                    value={locale}
                    onValueChange={(v) => setLocale(v as typeof locale)}
                >
                    <SelectTrigger
                        className="w-28"
                        aria-label={t('support.admin.settings.canned.locale')}
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">
                            {t('support.admin.settings.canned.any')}
                        </SelectItem>
                        {SUPPORT_LOCALES.map((l) => (
                            <SelectItem key={l} value={l}>
                                {localeNames[l]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <RichTextEditor
                value={body}
                onChange={setBody}
                variant="compact"
                maxLength={10000}
                placeholder={t('support.admin.settings.canned.body')}
                ariaLabel={t('support.admin.settings.canned.body')}
            />
            <div className="flex gap-2">
                <Button
                    size="sm"
                    variant="outline"
                    onClick={save}
                    disabled={pending || !title.trim() || !body.trim()}
                >
                    {pending ? <Spinner /> : canned ? <Save /> : <Plus />}
                    {canned
                        ? t('support.admin.settings.canned.save')
                        : t('support.admin.settings.canned.add')}
                </Button>
                {canned && (
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void remove()}
                        disabled={pending}
                    >
                        <Trash2 />
                        {t('support.admin.settings.canned.delete')}
                    </Button>
                )}
            </div>
        </div>
    );
}
