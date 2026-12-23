import { NavTabs } from './nav-tabs';

/**
 * The title row of a platform admin page, with the tabs of its nav item
 * (nav.ts `pages`) below it when it has any.
 */
export function Heading({
    title,
    description,
    icon,
    actions,
    testId,
}: {
    title: string;
    description?: string;
    icon: React.ReactNode;
    actions?: React.ReactNode;
    /** Names the title for tests. */
    testId?: string;
}) {
    return (
        <div className="mb-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary/20 to-primary/5 text-primary ring-1 ring-primary/15 [&_svg]:size-5">
                        {icon}
                    </span>
                    <div className="min-w-0">
                        <h1
                            className="truncate text-2xl font-semibold tracking-tight"
                            data-testid={testId}
                        >
                            {title}
                        </h1>
                        {description && (
                            <p className="text-sm text-muted-foreground">
                                {description}
                            </p>
                        )}
                    </div>
                </div>
                {actions && <div className="flex gap-2">{actions}</div>}
            </div>
            <NavTabs />
        </div>
    );
}
