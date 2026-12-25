'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { notify } from '@/components/notify';
import { useT } from '@/i18n/client';
import type { Locale } from '@/i18n/config';
import type { Settings } from '@/lib/types';
import { saveSettingsAction } from './actions';
import {
    DateFormatField,
    LocaleField,
    TimeFormatField,
    TimezoneField,
} from './fields';
import { LockedBadge } from './locked';
import { Row, Section } from './section';

type Values = Pick<
    Settings,
    | 'organization_name'
    | 'default_locale'
    | 'default_timezone'
    | 'date_format'
    | 'time_format'
    | 'send_read_receipts'
>;

const pick = (s: Settings): Values => ({
    organization_name: s.organization_name,
    default_locale: s.default_locale,
    default_timezone: s.default_timezone,
    date_format: s.date_format,
    time_format: s.time_format,
    send_read_receipts: s.send_read_receipts,
});

export function GeneralForm({
    settings,
    readOnly,
    part,
}: {
    settings: Settings;
    readOnly: boolean;
    /** Which of its sections to show; each saves its own fields. */
    part: 'organization' | 'regional' | 'receipts';
}) {
    const t = useT();
    const router = useRouter();
    const [saved, setSaved] = useState(() => pick(settings));
    const [v, setV] = useState(saved);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, start] = useTransition();
    const locked = (f: keyof Values) => settings.locked.includes(f);
    const badge = (f: keyof Values) =>
        locked(f) ? <LockedBadge field={f} /> : null;
    const set = <K extends keyof Values>(k: K, val: Values[K]) => {
        setV((p) => ({ ...p, [k]: val }));
        setErrors((e) => ({ ...e, [k]: '' }));
    };

    const changed = (Object.keys(v) as (keyof Values)[]).filter(
        (k) => v[k] !== saved[k] && !locked(k),
    );
    const save = () =>
        start(async () => {
            const patch = Object.fromEntries(changed.map((k) => [k, v[k]]));
            const r = await saveSettingsAction(patch, undefined, saved);
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setSaved(pick(r.data));
                setV(pick(r.data));
                router.refresh();
            }
        });

    return (
        <>
            {part === 'organization' && (
                <Section
                    title={t('settings.general.organization')}
                    readOnly={readOnly}
                    dirty={changed.includes('organization_name')}
                    saving={saving}
                    onSave={save}
                    onReset={() =>
                        set('organization_name', saved.organization_name)
                    }
                >
                    <Row
                        label={t('settings.general.organizationName')}
                        hint={t('settings.general.organizationHint')}
                        error={errors.organization_name}
                        badge={badge('organization_name')}
                        htmlFor="organization_name"
                    >
                        <Input
                            id="organization_name"
                            value={v.organization_name}
                            maxLength={120}
                            aria-invalid={
                                errors.organization_name ? true : undefined
                            }
                            disabled={readOnly || locked('organization_name')}
                            onChange={(e) =>
                                set('organization_name', e.target.value)
                            }
                        />
                    </Row>
                </Section>
            )}
            {part === 'receipts' && (
                <Section
                    title={t('settings.general.readReceipts')}
                    readOnly={readOnly}
                    dirty={changed.includes('send_read_receipts')}
                    saving={saving}
                    onSave={save}
                    onReset={() =>
                        set('send_read_receipts', saved.send_read_receipts)
                    }
                >
                    <Row
                        label={t('settings.general.readReceipts')}
                        hint={t('settings.general.readReceiptsHint')}
                        badge={badge('send_read_receipts')}
                        htmlFor="send_read_receipts"
                    >
                        <Switch
                            id="send_read_receipts"
                            checked={v.send_read_receipts}
                            disabled={readOnly || locked('send_read_receipts')}
                            onCheckedChange={(on) =>
                                set('send_read_receipts', on)
                            }
                        />
                    </Row>
                </Section>
            )}
            {part === 'regional' && (
                <Section
                    id="regional"
                    title={t('settings.general.regional')}
                    description={t('settings.general.regionalHint')}
                    readOnly={readOnly}
                    dirty={changed.some(
                        (k) =>
                            k !== 'organization_name' &&
                            k !== 'send_read_receipts',
                    )}
                    saving={saving}
                    onSave={save}
                    onReset={() =>
                        setV((p) => ({
                            ...saved,
                            organization_name: p.organization_name,
                            send_read_receipts: p.send_read_receipts,
                        }))
                    }
                >
                    <Row
                        label={t('settings.general.defaultLocale')}
                        badge={badge('default_locale')}
                    >
                        <LocaleField
                            value={v.default_locale as Locale}
                            onChange={(l) => set('default_locale', l)}
                            disabled={readOnly || locked('default_locale')}
                        />
                    </Row>
                    <Row
                        label={t('settings.general.defaultTimezone')}
                        badge={badge('default_timezone')}
                        htmlFor="default_timezone"
                    >
                        <TimezoneField
                            id="default_timezone"
                            value={v.default_timezone}
                            onChange={(z) => set('default_timezone', z)}
                            disabled={readOnly || locked('default_timezone')}
                        />
                    </Row>
                    <Row
                        label={t('settings.general.dateFormat')}
                        badge={badge('date_format')}
                    >
                        <DateFormatField
                            value={v.date_format}
                            onChange={(f) => set('date_format', f)}
                            locale={v.default_locale as Locale}
                            disabled={readOnly || locked('date_format')}
                        />
                    </Row>
                    <Row
                        label={t('settings.general.timeFormat')}
                        badge={badge('time_format')}
                    >
                        <TimeFormatField
                            value={v.time_format}
                            onChange={(f) => set('time_format', f)}
                            disabled={readOnly || locked('time_format')}
                        />
                    </Row>
                </Section>
            )}
        </>
    );
}
