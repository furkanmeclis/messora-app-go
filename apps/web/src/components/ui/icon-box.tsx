import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

/**
 * What a colour says, the same on every page: `success` is good, `warning`
 * waits for somebody, `danger` is a problem or takes something away,
 * `primary` is an action, `neutral` is over or off, `ai` is Ora.
 */
export const TONES = {
    primary: 'bg-primary/12 text-primary',
    success: 'bg-success/12 text-success-ink',
    warning: 'bg-warning/16 text-warning-ink',
    danger: 'bg-destructive/10 text-destructive-ink dark:bg-destructive/20',
    neutral: 'bg-muted text-muted-foreground',
    ai: 'bg-mint text-night',
} as const;

export type Tone = keyof typeof TONES;

/**
 * Colours that only tell things apart (a person, a topic). The same six, in
 * the same order, as the mobile app's `HUES` (apps/mobile/src/design/color.ts).
 */
export const HUES = {
    indigo: 'bg-[#4B4AD6]/14 text-[#4B4AD6] dark:bg-[#4B4AD6]/35 dark:text-indigo-200',
    teal: 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#0F766E]/35 dark:text-teal-200',
    pink: 'bg-[#B4235A]/14 text-[#B4235A] dark:bg-[#B4235A]/35 dark:text-pink-200',
    orange: 'bg-[#9A3412]/14 text-[#9A3412] dark:bg-[#9A3412]/40 dark:text-orange-200',
    blue: 'bg-[#1D4ED8]/14 text-[#1D4ED8] dark:bg-[#1D4ED8]/35 dark:text-blue-200',
    violet: 'bg-[#6D28D9]/14 text-[#6D28D9] dark:bg-[#6D28D9]/35 dark:text-violet-200',
} as const;

export type Hue = keyof typeof HUES;

const iconBoxVariants = cva(
    'inline-flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0',
    {
        variants: {
            size: {
                sm: "size-8 rounded-[10px] [&_svg:not([class*='size-'])]:size-4",
                default:
                    "size-9 rounded-[11px] [&_svg:not([class*='size-'])]:size-4.5",
                lg: "size-10 rounded-xl [&_svg:not([class*='size-'])]:size-5",
                xl: "size-14 rounded-2xl [&_svg:not([class*='size-'])]:size-6",
            },
        },
        defaultVariants: { size: 'default' },
    },
);

/**
 * The tinted square an icon stands in. `tone` carries a meaning, `hue` only
 * tells things apart. Hidden from screen readers: the words beside it say
 * the same, or `label` does where there are none.
 */
function IconBox({
    className,
    tone = 'primary',
    hue,
    size,
    label,
    ...props
}: React.ComponentProps<'span'> &
    VariantProps<typeof iconBoxVariants> & {
        tone?: Tone;
        hue?: Hue;
        label?: string;
    }) {
    return (
        <span
            data-slot="icon-box"
            data-tone={hue ? undefined : tone}
            role={label ? 'img' : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            className={cn(
                iconBoxVariants({ size }),
                hue ? HUES[hue] : TONES[tone],
                className,
            )}
            {...props}
        />
    );
}

/** An icon, a title and a line of text side by side: the head of a window. */
function IconHead({
    icon,
    tone,
    children,
}: {
    icon: React.ReactNode;
    tone?: Tone;
    children: React.ReactNode;
}) {
    return (
        <>
            <IconBox size="lg" tone={tone}>
                {icon}
            </IconBox>
            <div className="flex min-w-0 flex-1 flex-col gap-1 self-center text-left">
                {children}
            </div>
        </>
    );
}

export { IconBox, IconHead };
