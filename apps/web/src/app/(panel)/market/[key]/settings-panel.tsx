'use client';

import { useState, useTransition } from 'react';
import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { mapField, mappingTargets } from '@/lib/extension-tools';
import type { Schemas } from '@/lib/types';
import { updateExtensionSettingsAction } from '../actions';

type Form = Schemas['ExtensionSettingsForm'];
type FormField = Schemas['ExtensionSettingsFormField'];

const NONE = '__none';

/** An extension's settings: what is synced, and which contact field each of
 * the third party's fields goes to. A switch is saved as it is turned. */
export function SettingsPanel({
    extensionKey,
    form,
    attributes,
}: {
    extensionKey: string;
    form: Form;
    /** The workspace's own contact fields. */
    attributes: string[];
}) {
    const t = useT();
    const [values, setValues] = useState<Record<string, unknown>>(() =>
        Object.fromEntries(form.fields.map((f) => [f.key, f.value])),
    );
    const [saving, setSaving] = useState<string | null>(null);
    const [pending, start] = useTransition();
    const save = (key: string, value: unknown) => {
        const before = values[key];
        setValues((v) => ({ ...v, [key]: value }));
        setSaving(key);
        start(async () => {
            const r = await updateExtensionSettingsAction(extensionKey, {
                [key]: value,
            });
            if (!notify(r)) setValues((v) => ({ ...v, [key]: before }));
            setSaving(null);
        });
    };
    const props = (f: FormField) => ({
        field: f,
        value: values[f.key],
        busy: pending && saving === f.key,
        disabled: pending,
        onSave: (v: unknown) => save(f.key, v),
    });
    return (
        <Card data-testid="extension-settings">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <SlidersHorizontal className="size-4 text-primary" />
                    {t('market.manage.settings.title')}
                </CardTitle>
                <CardDescription>
                    {t('market.manage.settings.hint')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
                {form.fields.map((f) =>
                    f.type === 'toggle' ? (
                        <Toggle key={f.key} {...props(f)} />
                    ) : f.type === 'field_mapping' ? (
                        <Mapping
                            key={f.key}
                            {...props(f)}
                            extensionKey={extensionKey}
                            attributes={attributes}
                        />
                    ) : (
                        <Plain key={f.key} {...props(f)} />
                    ),
                )}
            </CardContent>
        </Card>
    );
}

type FieldProps = {
    field: FormField;
    value: unknown;
    busy: boolean;
    disabled: boolean;
    onSave: (v: unknown) => void;
};

function Toggle({ field: f, value, busy, disabled, onSave }: FieldProps) {
    const id = `setting-${f.key}`;
    return (
        <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
                <Label htmlFor={id}>{f.label}</Label>
                {f.help && (
                    <p
                        id={`${id}-hint`}
                        className="text-sm text-muted-foreground"
                    >
                        {f.help}
                    </p>
                )}
            </div>
            <span className="flex shrink-0 items-center gap-2 pt-0.5">
                {busy && <Spinner className="size-3.5" />}
                <Switch
                    id={id}
                    checked={value === true}
                    disabled={disabled}
                    aria-describedby={f.help ? `${id}-hint` : undefined}
                    onCheckedChange={onSave}
                />
            </span>
        </div>
    );
}

function Plain({ field: f, value, busy, disabled, onSave }: FieldProps) {
    const t = useT();
    const id = `setting-${f.key}`;
    const now = value === undefined || value === null ? '' : String(value);
    const [draft, setDraft] = useState(now);
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id}>{f.label}</Label>
            {f.type === 'select' ? (
                <Select value={now} disabled={disabled} onValueChange={onSave}>
                    <SelectTrigger id={id} className="w-full sm:max-w-xs">
                        <SelectValue placeholder={t('common.select')} />
                    </SelectTrigger>
                    <SelectContent>
                        {(f.options ?? []).map((o) => (
                            <SelectItem key={o} value={o}>
                                {o}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            ) : (
                <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        const v = draft.trim();
                        onSave(
                            v === ''
                                ? null
                                : f.type === 'number'
                                  ? Number(v)
                                  : v,
                        );
                    }}
                >
                    <Input
                        id={id}
                        type={f.type === 'number' ? 'number' : 'text'}
                        step="any"
                        maxLength={1000}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                    />
                    <Button
                        type="submit"
                        variant="outline"
                        disabled={disabled || draft.trim() === now}
                    >
                        {busy && <Spinner />} {t('common.save')}
                    </Button>
                </form>
            )}
            {f.help && (
                <p className="text-sm text-muted-foreground">{f.help}</p>
            )}
        </div>
    );
}

function Mapping({
    field: f,
    value,
    busy,
    disabled,
    onSave,
    extensionKey,
    attributes,
}: FieldProps & { extensionKey: string; attributes: string[] }) {
    const t = useT();
    const mapping = (value ?? {}) as Record<string, string>;
    return (
        <fieldset
            className="space-y-3 border-t pt-5"
            data-testid="field-mapping"
        >
            <legend className="sr-only">{f.label}</legend>
            <div className="space-y-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                    {f.label} {busy && <Spinner className="size-3.5" />}
                </p>
                {f.help && (
                    <p className="text-sm text-muted-foreground">{f.help}</p>
                )}
            </div>
            <ul className="divide-y rounded-lg border">
                {f.source_fields.map((s) => {
                    const current = mapping[s.key] ?? '';
                    const to = mappingTargets(
                        extensionKey,
                        s.key,
                        attributes,
                        current,
                    );
                    return (
                        <li
                            key={s.key}
                            className="grid items-center gap-x-3 gap-y-1.5 p-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)]"
                        >
                            <Label htmlFor={`map-${s.key}`}>{s.label}</Label>
                            <ArrowRight
                                aria-hidden
                                className="hidden size-4 text-muted-foreground sm:block"
                            />
                            <Select
                                value={current || NONE}
                                disabled={disabled}
                                onValueChange={(v) =>
                                    onSave(
                                        mapField(
                                            mapping,
                                            s.key,
                                            v === NONE ? '' : v,
                                        ),
                                    )
                                }
                            >
                                <SelectTrigger
                                    id={`map-${s.key}`}
                                    size="sm"
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NONE}>
                                        {t('market.manage.settings.nowhere')}
                                    </SelectItem>
                                    <SelectItem value={to.own}>
                                        {t('market.manage.settings.ownField', {
                                            name: to.own.slice(5),
                                        })}
                                    </SelectItem>
                                    <SelectGroup>
                                        <SelectLabel>
                                            {t('market.manage.settings.vars')}
                                        </SelectLabel>
                                        {to.vars.map((v) => (
                                            <SelectItem key={v} value={v}>
                                                {t(
                                                    `contacts.segments.fields.${v}` as MessageKey,
                                                )}
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                    {to.attributes.length > 0 && (
                                        <SelectGroup>
                                            <SelectLabel>
                                                {t(
                                                    'market.manage.settings.attributes',
                                                )}
                                            </SelectLabel>
                                            {to.attributes.map((a) => (
                                                <SelectItem key={a} value={a}>
                                                    {a.slice(5)}
                                                </SelectItem>
                                            ))}
                                        </SelectGroup>
                                    )}
                                </SelectContent>
                            </Select>
                        </li>
                    );
                })}
            </ul>
        </fieldset>
    );
}
