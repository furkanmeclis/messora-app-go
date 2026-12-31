'use client';

import { useId, useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { FREQUENCIES, type Frequency } from '@/lib/feedback';
import { setFrequencyAction } from './actions';

/**
 * How often the person is asked, saved at once. After "Never" one question
 * may be answered or skipped; that is the last one.
 */
export function FrequencyField({
    value,
    onChange,
}: {
    value: Frequency;
    onChange: (v: Frequency) => void;
}) {
    const t = useT();
    const id = useId();
    const [why, setWhy] = useState(false);
    const [reason, setReason] = useState('');
    const [pending, start] = useTransition();
    const choose = (frequency: Frequency) =>
        start(async () => {
            const r = await setFrequencyAction({ frequency });
            if (!notify(r)) return;
            onChange(frequency);
            setWhy(frequency === 'never');
        });
    const send = () =>
        start(async () => {
            const r = await setFrequencyAction({
                frequency: 'never',
                reason: reason.trim(),
            });
            if (!r.ok) {
                notify(r);
                return;
            }
            setWhy(false);
            setReason('');
        });
    return (
        <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor={id}>{t('feedback.frequency.label')}</Label>
                <Select
                    value={value}
                    onValueChange={(v) => choose(v as Frequency)}
                    disabled={pending}
                >
                    <SelectTrigger
                        id={id}
                        size="sm"
                        className="w-44"
                        data-testid="feedback-frequency"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {FREQUENCIES.map((f) => (
                            <SelectItem key={f} value={f}>
                                {t(`feedback.frequency.${f}`)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            {why && (
                <div className="grid gap-2" data-testid="feedback-why">
                    <Label htmlFor={`${id}-why`}>
                        {t('feedback.frequency.why')}
                    </Label>
                    <Textarea
                        id={`${id}-why`}
                        rows={2}
                        maxLength={2000}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setWhy(false)}
                        >
                            {t('feedback.frequency.skip')}
                        </Button>
                        <Button
                            size="sm"
                            disabled={pending || !reason.trim()}
                            onClick={send}
                        >
                            {pending && <Spinner />}
                            {t('feedback.panel.send')}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
}
