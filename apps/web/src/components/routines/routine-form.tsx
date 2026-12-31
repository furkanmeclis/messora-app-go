'use client';

import { useState } from 'react';
import { FormDialog } from '@/app/(panel)/ai-knowledge/form-dialog';
import { notify } from '@/components/notify';
import { TimezoneSelect } from '@/components/timezone-select';
import {
    Field,
    FieldDescription,
    FieldError,
    FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import { formatCredits } from '@/lib/plan';
import {
    dayName,
    inOrder,
    monthly,
    timesWith,
    WEEKDAYS,
    type Routine,
    type RoutineKind,
    type Weekday,
} from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { addRoutineAction, updateRoutineAction } from './actions';

/** Days, time and time zone of a routine, and what a job should do. */
export function RoutineForm({
    kind,
    routine,
    timezone,
    estimate,
    onClose,
}: {
    kind: RoutineKind;
    /** The one to change; none: a new one. */
    routine?: Routine;
    timezone: string;
    estimate?: Schemas['AssistantRoutineEstimate'];
    onClose: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const name = t(`routines.kinds.${kind}`);
    const [days, setDays] = useState<readonly Weekday[]>(
        routine?.days ??
            (kind === 'suggestions' ? ['mon'] : WEEKDAYS.slice(0, 5)),
    );
    const [time, setTime] = useState(routine?.time ?? '09:00');
    const [missing, setMissing] = useState(false);
    const [form, setForm] = useState<HTMLDivElement | null>(null);
    const run = estimate?.credits_per_run ?? null;
    const month = monthly(run, days.length);
    const toggle = (d: Weekday) => {
        setMissing(false);
        setDays((v) => (v.includes(d) ? v.filter((x) => x !== d) : [...v, d]));
    };
    const submit = async () => {
        if (days.length === 0) {
            setMissing(true);
            return false;
        }
        const data = new FormData(form?.closest('form') ?? undefined);
        const text = (k: string) => String(data.get(k) ?? '').trim();
        const body = {
            days: inOrder(days),
            time,
            timezone: text('timezone'),
            ...(kind === 'task'
                ? { title: text('title'), instructions: text('instructions') }
                : {}),
        };
        return notify(
            routine
                ? await updateRoutineAction(routine.id, body)
                : await addRoutineAction({ kind, ...body }),
        );
    };
    return (
        <FormDialog
            title={t(routine ? 'routines.editTitle' : 'routines.addTitle', {
                kind: name,
            })}
            description={t(`routines.kindHints.${kind}`)}
            submitLabel={t(routine ? 'routines.save' : 'routines.add')}
            onSubmit={submit}
            onClose={onClose}
        >
            <div ref={setForm} className="grid gap-4">
                {kind === 'task' && (
                    <>
                        <Field>
                            <FieldLabel htmlFor="routine-instructions">
                                {t('routines.instructions')}
                            </FieldLabel>
                            <Textarea
                                id="routine-instructions"
                                name="instructions"
                                required
                                maxLength={2000}
                                rows={4}
                                defaultValue={routine?.instructions}
                                aria-describedby="routine-instructions-hint"
                            />
                            <FieldDescription id="routine-instructions-hint">
                                {t('routines.instructionsHint')}
                            </FieldDescription>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="routine-title">
                                {t('routines.name')}
                            </FieldLabel>
                            <Input
                                id="routine-title"
                                name="title"
                                maxLength={120}
                                defaultValue={routine?.title}
                            />
                        </Field>
                    </>
                )}
                <fieldset>
                    <legend className="mb-2 text-sm font-medium">
                        {t('routines.days')}
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map((d) => (
                            <button
                                key={d}
                                type="button"
                                aria-pressed={days.includes(d)}
                                aria-label={dayName(d, locale)}
                                onClick={() => toggle(d)}
                                className={cn(
                                    'min-h-9 min-w-11 rounded-lg border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                    days.includes(d)
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'hover:bg-accent',
                                )}
                            >
                                {dayName(d, locale, 'short')}
                            </button>
                        ))}
                    </div>
                    {missing && (
                        <FieldError className="mt-2">
                            {t('routines.chooseDay')}
                        </FieldError>
                    )}
                </fieldset>
                <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                    <Field>
                        <FieldLabel htmlFor="routine-time">
                            {t('routines.time')}
                        </FieldLabel>
                        <Select value={time} onValueChange={setTime}>
                            <SelectTrigger id="routine-time">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {timesWith(time).map((x) => (
                                    <SelectItem key={x} value={x}>
                                        {x}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                    <TimezoneSelect
                        name="timezone"
                        label={t('routines.timezone')}
                        defaultValue={routine?.timezone ?? timezone}
                    />
                </div>
                <div
                    className="rounded-lg bg-muted/50 p-3 text-sm"
                    data-testid="routine-cost"
                >
                    <p>
                        {run === null || month === null
                            ? t('routines.costUnknown')
                            : t('routines.cost', {
                                  run: formatCredits(
                                      Math.round(run * 10) / 10,
                                      locale,
                                  ),
                                  month: formatCredits(month, locale),
                              })}{' '}
                        {estimate?.measured && t('routines.costMeasured')}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {t('routines.costNote')}
                    </p>
                </div>
            </div>
        </FormDialog>
    );
}
