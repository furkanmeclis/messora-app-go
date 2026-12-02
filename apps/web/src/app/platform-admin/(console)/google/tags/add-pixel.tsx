'use client';

import { useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import {
    eventMode,
    PIXEL_PLACEHOLDER,
    pixelErrors,
    pixelRequest,
    TEMPLATES,
    WEBSITE_EVENTS,
    type PixelForm,
    type Template,
} from '@/lib/google';
import type { Schemas } from '@/lib/types';
import { createTagAction } from '../../../google-actions';

const CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP'];

/** Adds a pixel from a template to the draft. */
export function AddPixel({
    data,
    measurementId,
    onClose,
}: {
    data: Schemas['PlatformGoogleTags'];
    measurementId: string;
    onClose: () => void;
}) {
    const t = useT();
    const [f, setF] = useState<PixelForm>({
        template: 'google_ads',
        pixelId: '',
        event: 'generate_lead',
        label: '',
        value: '',
        currency: 'TRY',
        pixelEvent: '',
        name: '',
    });
    const [touched, setTouched] = useState(false);
    const [pending, start] = useTransition();
    const errors = pixelErrors(f);
    const set = (v: Partial<PixelForm>) => setF({ ...f, ...v });
    const choose = (template: Template) => {
        setTouched(false);
        setF({
            ...f,
            template,
            pixelId: template === 'ga4' ? measurementId : '',
            event: eventMode(template) === 'required' ? 'generate_lead' : '',
            pixelEvent: '',
        });
    };
    const mode = eventMode(f.template);
    const ads = f.template === 'google_ads';

    const error = (key: keyof typeof errors, example?: string) => {
        const e = touched ? errors[key] : undefined;
        if (!e) return undefined;
        if (e === 'required') return t('google.tags.add.errors.required');
        return example
            ? t('google.tags.add.errors.format', { example })
            : t('google.tags.add.errors.formatPlain');
    };

    return (
        <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{t('google.tags.add.title')}</DialogTitle>
                    <DialogDescription>
                        {t('google.tags.add.description', {
                            container: data.container.public_id,
                        })}
                    </DialogDescription>
                </DialogHeader>
                <form
                    noValidate
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setTouched(true);
                        if (Object.keys(errors).length) return;
                        start(async () => {
                            const r = await createTagAction(
                                pixelRequest(data.workspace_id, f),
                            );
                            if (notify(r)) onClose();
                        });
                    }}
                >
                    <RadioCards
                        value={f.template}
                        onValueChange={(v) => choose(v as Template)}
                        aria-label={t('google.tags.add.template')}
                        className="sm:grid-cols-2"
                    >
                        {TEMPLATES.map((x) => (
                            <RadioCard
                                key={x}
                                value={x}
                                data-testid={`pixel-${x}`}
                            >
                                <span className="font-medium">
                                    {t(`google.tags.add.templates.${x}`)}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                    {t(`google.tags.add.hints.${x}`)}
                                </span>
                            </RadioCard>
                        ))}
                    </RadioCards>
                    <Field
                        id="pixel-id"
                        label={t(`google.tags.add.ids.${f.template}`)}
                        error={error('pixelId', PIXEL_PLACEHOLDER[f.template])}
                        hint={
                            f.template === 'ga4'
                                ? t('google.tags.add.ga4Warning')
                                : undefined
                        }
                        value={f.pixelId}
                        placeholder={PIXEL_PLACEHOLDER[f.template]}
                        onChange={(pixelId) => set({ pixelId })}
                        mono
                    />
                    {ads && (
                        <>
                            <Field
                                id="pixel-label"
                                label={t('google.tags.add.label')}
                                error={error('label', 'AbC-D_efGh12')}
                                value={f.label}
                                onChange={(label) => set({ label })}
                                mono
                            />
                            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
                                <Field
                                    id="pixel-value"
                                    label={t('google.tags.add.value')}
                                    error={error('value', '49.90')}
                                    value={f.value}
                                    onChange={(value) => set({ value })}
                                />
                                <div className="grid content-start gap-1.5">
                                    <Label htmlFor="pixel-currency">
                                        {t('google.tags.add.currency')}
                                    </Label>
                                    <Select
                                        value={f.currency}
                                        onValueChange={(currency) =>
                                            set({ currency })
                                        }
                                    >
                                        <SelectTrigger
                                            id="pixel-currency"
                                            className="w-full"
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {CURRENCIES.map((c) => (
                                                <SelectItem key={c} value={c}>
                                                    {c}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </>
                    )}
                    {mode !== 'none' && (
                        <Field
                            id="pixel-event"
                            label={
                                mode === 'required'
                                    ? t('google.tags.add.event')
                                    : t('google.tags.add.eventOptional')
                            }
                            hint={
                                mode === 'required'
                                    ? t('google.tags.add.eventHint')
                                    : t('google.tags.add.eventHintOptional')
                            }
                            error={error('event', 'generate_lead')}
                            value={f.event}
                            onChange={(event) => set({ event })}
                            list={WEBSITE_EVENTS}
                            mono
                        />
                    )}
                    {f.event.trim() &&
                        (f.template === 'meta_pixel' ||
                            f.template === 'tiktok' ||
                            f.template === 'linkedin') && (
                            <Field
                                id="pixel-network-event"
                                label={t(
                                    `google.tags.add.pixelEvent.${f.template}`,
                                )}
                                error={error('pixelEvent')}
                                value={f.pixelEvent}
                                placeholder={
                                    {
                                        meta_pixel: 'Lead',
                                        tiktok: 'SubmitForm',
                                        linkedin: '12345678',
                                    }[f.template]
                                }
                                onChange={(pixelEvent) => set({ pixelEvent })}
                                mono
                            />
                        )}
                    <Field
                        id="pixel-name"
                        label={t('google.tags.add.name')}
                        value={f.name}
                        onChange={(name) => set({ name })}
                    />
                    <p className="text-xs text-muted-foreground">
                        {ads || f.template === 'ga4'
                            ? t('google.tags.add.consentGoogle')
                            : t('google.tags.add.consent')}
                    </p>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={pending}
                            onClick={onClose}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={pending}
                            data-testid="pixel-submit"
                        >
                            {t('google.tags.add.submit')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function Field({
    id,
    label,
    value,
    onChange,
    error,
    hint,
    placeholder,
    list,
    mono,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (v: string) => void;
    error?: string;
    hint?: string;
    placeholder?: string;
    list?: string[];
    mono?: boolean;
}) {
    return (
        <div className="grid content-start gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Input
                id={id}
                value={value}
                maxLength={120}
                placeholder={placeholder}
                autoComplete="off"
                spellCheck={false}
                list={list && `${id}-list`}
                aria-invalid={!!error}
                aria-describedby={error || hint ? `${id}-note` : undefined}
                className={mono ? 'font-mono' : undefined}
                onChange={(e) => onChange(e.target.value)}
            />
            {list && (
                <datalist id={`${id}-list`}>
                    {list.map((v) => (
                        <option key={v} value={v} />
                    ))}
                </datalist>
            )}
            {(error || hint) && (
                <p
                    id={`${id}-note`}
                    className={
                        error
                            ? 'text-xs text-destructive'
                            : 'text-xs text-muted-foreground'
                    }
                >
                    {error ?? hint}
                </p>
            )}
        </div>
    );
}
