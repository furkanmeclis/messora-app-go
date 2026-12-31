'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Segmented } from '@/components/ui/segmented';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { OWNERS, toggle, type NumberChoice, type Owner } from '@/lib/clickfix';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

/**
 * Which numbers a ClickFix organisation may use, and who gives the
 * automatic replies on each (docs/CLICKFIX.md §6). One answer decides for
 * the AI and the automations; "Advanced" splits them.
 */
export function ClickfixNumbers({
    numbers,
    connectionId,
    value,
    onChange,
    disabled,
}: {
    numbers: Schemas['ClickfixNumber'][];
    /** The connection being changed; its own numbers can be chosen. */
    connectionId?: string;
    value: NumberChoice[];
    onChange: (v: NumberChoice[]) => void;
    disabled?: boolean;
}) {
    const t = useT();
    const uid = useId();
    const set = (id: string, change: Partial<NumberChoice>) =>
        onChange(value.map((c) => (c.id === id ? { ...c, ...change } : c)));
    return (
        <fieldset data-testid="clickfix-numbers">
            <legend className="mb-1 text-sm font-semibold">
                {t('clickfix.numbers.title')}
            </legend>
            <p className="mb-3 text-xs text-muted-foreground">
                {t('clickfix.numbers.hint')}
            </p>
            <ul className="grid gap-2">
                {numbers.map((n) => {
                    const taken =
                        n.in_use &&
                        (!connectionId || n.connection_id !== connectionId);
                    const choice = value.find((c) => c.id === n.id);
                    const id = `${uid}-${n.id}`;
                    return (
                        <li
                            key={n.id}
                            className={cn(
                                'rounded-lg border p-3',
                                taken && 'opacity-60',
                                choice && 'border-primary/40 bg-primary/5',
                            )}
                        >
                            <div className="flex items-start gap-3">
                                <Checkbox
                                    id={id}
                                    className="mt-0.5"
                                    disabled={disabled || taken}
                                    checked={!!choice}
                                    onCheckedChange={(v) =>
                                        onChange(
                                            toggle(value, n.id, v === true),
                                        )
                                    }
                                    data-testid={`clickfix-number-${n.id}`}
                                />
                                <label
                                    htmlFor={id}
                                    className="grid flex-1 gap-0.5 text-sm"
                                >
                                    <span className="font-medium">
                                        {n.verified_name ||
                                            n.display_phone_number}
                                    </span>
                                    {n.verified_name && (
                                        <span className="text-xs text-muted-foreground">
                                            {n.display_phone_number}
                                        </span>
                                    )}
                                </label>
                                {taken && (
                                    <Badge variant="outline">
                                        {t('clickfix.numbers.inUse')}
                                    </Badge>
                                )}
                            </div>
                            {choice && (
                                <Owners
                                    choice={choice}
                                    disabled={disabled}
                                    onChange={(c) => set(n.id, c)}
                                />
                            )}
                        </li>
                    );
                })}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
                {t('clickfix.numbers.ownerHint')}
            </p>
        </fieldset>
    );
}

function Owners({
    choice,
    onChange,
    disabled,
}: {
    choice: NumberChoice;
    onChange: (c: Partial<NumberChoice>) => void;
    disabled?: boolean;
}) {
    const t = useT();
    const split = choice.ai !== choice.automations;
    const [advanced, setAdvanced] = useState(split);
    const options = OWNERS.map((o) => ({
        value: o,
        label: t(`clickfix.numbers.owners.${o}` as MessageKey),
    }));
    const pick = (label: string, value: Owner, set: (o: Owner) => void) => (
        <Segmented
            aria-label={label}
            options={options}
            value={value}
            onValueChange={set}
            disabled={disabled}
        />
    );
    return (
        <div className="mt-3 grid gap-2 border-t pt-3 sm:pl-7">
            {advanced ? (
                <>
                    <p className="text-xs font-medium">
                        {t('clickfix.numbers.ai')}
                    </p>
                    {pick(t('clickfix.numbers.ai'), choice.ai, (ai) =>
                        onChange({ ai }),
                    )}
                    <p className="mt-1 text-xs font-medium">
                        {t('clickfix.numbers.automations')}
                    </p>
                    {pick(
                        t('clickfix.numbers.automations'),
                        choice.automations,
                        (automations) => onChange({ automations }),
                    )}
                </>
            ) : (
                <>
                    <p className="text-xs font-medium">
                        {t('clickfix.numbers.owner')}
                    </p>
                    {pick(t('clickfix.numbers.owner'), choice.ai, (o) =>
                        onChange({ ai: o, automations: o }),
                    )}
                    <button
                        type="button"
                        className="flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
                        onClick={() => setAdvanced(true)}
                        disabled={disabled}
                        data-testid="clickfix-advanced"
                    >
                        {t('clickfix.numbers.advanced')}
                        <ChevronDown className="size-3" aria-hidden />
                    </button>
                </>
            )}
        </div>
    );
}
