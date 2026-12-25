import { cn } from '@/lib/utils';

type Tone = 'default' | 'success' | 'warning' | 'danger' | 'info';

const toneClass: Record<Tone, string> = {
    default: 'bg-primary/10 text-primary',
    info: 'bg-primary/10 text-primary',
    success: 'bg-mint/20 text-emerald-700 dark:text-mint',
    warning: 'bg-coral/15 text-[#B4441F] dark:text-coral',
    danger: 'bg-destructive/10 text-destructive',
};

/** The card each screen puts its form or message in. */
export function AuthCard({
    title,
    description,
    icon: Icon,
    tone = 'default',
    logoUrl,
    children,
    footer,
}: {
    title: string;
    description?: React.ReactNode;
    icon?: React.ComponentType<{ className?: string }>;
    tone?: Tone;
    /** A workspace logo shown above the title. */
    logoUrl?: string | null;
    children?: React.ReactNode;
    /** Shown under the card (e.g. "New to Messora? Create an account"). */
    footer?: React.ReactNode;
}) {
    return (
        <div className="flex flex-col gap-5">
            <section
                aria-labelledby="auth-title"
                className="rounded-2xl border border-black/5 bg-card p-6 shadow-[0_1px_2px_rgb(11_18_32/0.04),0_12px_32px_-12px_rgb(11_18_32/0.12)] sm:p-8 dark:border-white/8 dark:shadow-none"
            >
                {logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- same-origin logo of any size
                    <img
                        src={logoUrl}
                        alt=""
                        className="mb-5 h-10 w-auto max-w-[160px] object-contain"
                    />
                )}
                {Icon && !logoUrl && (
                    <span
                        className={cn(
                            'mb-5 flex size-12 items-center justify-center rounded-2xl',
                            toneClass[tone],
                        )}
                    >
                        <Icon className="size-6" />
                    </span>
                )}
                <h1
                    id="auth-title"
                    className="font-display text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-balance"
                >
                    {title}
                </h1>
                {description && (
                    <div className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                        {description}
                    </div>
                )}
                {children && <div className="mt-6">{children}</div>}
            </section>
            {footer && (
                <div className="text-center text-sm text-muted-foreground">
                    {footer}
                </div>
            )}
        </div>
    );
}
