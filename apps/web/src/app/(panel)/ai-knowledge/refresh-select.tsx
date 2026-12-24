'use client';

import { Field, FieldLabel } from '@/components/ui/field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import { REFRESH, type Source } from './source-ui';

/** How often a website is read again by itself. */
export function RefreshSelect({
    value,
    onChange,
}: {
    value: Source['refresh_every'];
    onChange: (v: Source['refresh_every']) => void;
}) {
    const t = useT();
    return (
        <Field>
            <FieldLabel htmlFor="refresh-every">
                {t('knowledge.form.refreshEvery')}
            </FieldLabel>
            <Select
                value={value}
                onValueChange={(v) => onChange(v as Source['refresh_every'])}
            >
                <SelectTrigger id="refresh-every" className="w-full">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {REFRESH.map((r) => (
                        <SelectItem key={r} value={r}>
                            {t(`knowledge.refreshEvery.${r}`)}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </Field>
    );
}
