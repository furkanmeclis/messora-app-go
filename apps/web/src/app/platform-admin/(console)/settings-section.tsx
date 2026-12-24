import { cn } from '@/lib/utils';

/**
 * One topic of a record's settings: what it is on the left, its fields in a
 * card on the right (under each other on a phone).
 */
export function SettingsSection({
    title,
    description,
    icon,
    danger = false,
    children,
    ...rest
}: {
    title: string;
    description?: string;
    icon?: React.ReactNode;
    danger?: boolean;
    children: React.ReactNode;
} & Omit<React.ComponentProps<'section'>, 'title'>) {
    return (
        <section
            className="grid gap-3 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8"
            {...rest}
        >
            <div className="grid h-fit gap-1">
                <h2
                    className={cn(
                        'flex items-center gap-2 font-semibold [&_svg]:size-4',
                        danger
                            ? 'text-destructive'
                            : '[&_svg]:text-muted-foreground',
                    )}
                >
                    {icon}
                    {title}
                </h2>
                {description && (
                    <p className="text-sm text-muted-foreground">
                        {description}
                    </p>
                )}
            </div>
            <div
                className={cn(
                    'min-w-0 rounded-2xl border bg-card p-4 shadow-xs sm:p-5',
                    danger && 'border-destructive/30',
                )}
            >
                {children}
            </div>
        </section>
    );
}
