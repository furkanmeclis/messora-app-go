'use client';

import { usePathname } from 'next/navigation';
import { TabNav } from '@/components/tab-nav';
import { useT } from '@/i18n/client';

/**
 * One shell for the full detail pages (company, user, ticket, error group,
 * mobile error, onboarding, plan editor, partner report; spec §7.2): a
 * header with the status and the actions, the record's own tabs, then the
 * body with a facts column beside it (below it on a phone).
 */
export function AdminDetailPage({
    title,
    description,
    icon,
    status,
    actions,
    tabs,
    facts,
    children,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    icon?: React.ReactNode;
    status?: React.ReactNode;
    actions?: React.ReactNode;
    /** The record's tabs; the one whose href is the current path is active. */
    tabs?: { href: string; label: string }[];
    facts?: React.ReactNode;
    children: React.ReactNode;
}) {
    const t = useT();
    const pathname = usePathname();
    return (
        <div className="min-w-0">
            <header className="mb-6" data-testid="admin-detail-header">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-4">
                        {icon && (
                            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary/20 to-primary/5 text-primary ring-1 ring-primary/15 [&_svg]:size-5">
                                {icon}
                            </span>
                        )}
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="min-w-0 truncate text-2xl font-semibold tracking-tight">
                                    {title}
                                </h1>
                                {status}
                            </div>
                            {description && (
                                <p className="text-sm text-muted-foreground">
                                    {description}
                                </p>
                            )}
                        </div>
                    </div>
                    {actions && (
                        <div className="flex flex-wrap gap-2">{actions}</div>
                    )}
                </div>
                {tabs && tabs.length > 0 && (
                    <TabNav
                        className="mt-5"
                        label={t('admin.shell.detail')}
                        items={tabs.map((tab) => ({
                            href: tab.href,
                            label: tab.label,
                            active: tab.href.split('?')[0] === pathname,
                        }))}
                    />
                )}
            </header>
            {facts ? (
                <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                    <div className="min-w-0">{children}</div>
                    <aside
                        className="h-fit rounded-2xl border bg-card p-4 shadow-xs"
                        aria-label={t('admin.shell.detail')}
                        data-testid="admin-detail-facts"
                    >
                        {facts}
                    </aside>
                </div>
            ) : (
                children
            )}
        </div>
    );
}
