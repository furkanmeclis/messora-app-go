'use client';

import * as React from 'react';
import { cn } from 'cn';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';

export type SegmentedOption<T extends string> = {
    value: T;
    label: React.ReactNode;
    icon?: React.ReactNode;
    /** How many the choice holds: a number, or a text such as "99+". */
    count?: React.ReactNode;
    /** Accessible name (and tooltip) of an icon-only option. */
    title?: string;
    /** This option alone cannot be chosen. */
    disabled?: boolean;
    testId?: string;
};

/** A compact single choice (a row of joined buttons). */
function Segmented<T extends string>({
    options,
    value,
    defaultValue,
    onValueChange,
    name,
    className,
    disabled,
    fill = false,
    'aria-label': ariaLabel,
}: {
    options: SegmentedOption<T>[];
    value?: T;
    defaultValue?: T;
    onValueChange?: (v: T) => void;
    name?: string;
    className?: string;
    disabled?: boolean;
    /** Spread the options evenly over the full width (form fields). */
    fill?: boolean;
    'aria-label'?: string;
}) {
    return (
        <RadioGroupPrimitive.Root
            name={name}
            value={value}
            defaultValue={defaultValue}
            onValueChange={(v) => onValueChange?.(v as T)}
            disabled={disabled}
            aria-label={ariaLabel}
            // No orientation: narrow places stack the options, so arrow up
            // and down move too.
            className={cn(
                'inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1',
                fill && 'flex w-full flex-nowrap',
                className,
            )}
        >
            {options.map((o) => (
                <RadioGroupPrimitive.Item
                    key={o.value}
                    value={o.value}
                    disabled={o.disabled}
                    data-testid={o.testId}
                    aria-label={o.title}
                    title={o.title}
                    className={cn(
                        'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-all outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-sm dark:data-[state=checked]:bg-input/30 dark:data-[state=checked]:ring-1 dark:data-[state=checked]:ring-input [&_svg]:size-4',
                        fill && 'flex-1 justify-center',
                    )}
                >
                    {o.icon}
                    {o.label}
                    {o.count !== undefined && (
                        <span
                            data-slot="count"
                            className="text-xs font-normal tabular-nums opacity-80"
                        >
                            {o.count}
                        </span>
                    )}
                </RadioGroupPrimitive.Item>
            ))}
        </RadioGroupPrimitive.Root>
    );
}

export { Segmented };
