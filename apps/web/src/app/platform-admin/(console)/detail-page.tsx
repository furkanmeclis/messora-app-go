'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { TabNav, type TabNavItem } from '@/components/tab-nav';
import { useT } from '@/i18n/client';

/** A record tab; without `active`, the one whose href is the path is. */
export type DetailTab = { href: string; label: string } & Partial<
    Pick<TabNavItem, 'active' | 'mark' | 'scroll' | 'testId'>
>;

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
    back,
    tabs,
    tabsLabel,
    facts,
    children,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    icon?: React.ReactNode;
    status?: React.ReactNode;
    actions?: React.ReactNode;
    /** The link back to the list, above the header. */
    back?: { href: string; label: string };
    /** The record's tabs; the one whose href is the current path is active. */
    tabs?: DetailTab[];
    /** The tab row's accessible name (default "Details"). */
    tabsLabel?: string;
    facts?: React.ReactNode;
    children: React.ReactNode;
}) {
    const t = useT();
    const pathname = usePathname();
    return (
        <div className="min-w-0">
            {back && (
                <Link
                    href={back.href}
                    className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="size-4" /> {back.label}
                </Link>
            )}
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
                                <div className="text-sm text-muted-foreground">
                                    {description}
                                </div>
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
                        label={tabsLabel ?? t('admin.shell.detail')}
                        items={tabs.map((tab) => ({
                            ...tab,
                            active:
                                tab.active ??
                                tab.href.split('?')[0] === pathname,
                        }))}
                    />
                )}
            </header>
            {facts ? (
                <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
                    <div className="min-w-0">{children}</div>
                    <aside
                        className="grid h-fit min-w-0 gap-4"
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

/** A card in the facts column. */
export function FactsCard({
    title,
    children,
    ...rest
}: {
    title?: React.ReactNode;
    children: React.ReactNode;
} & Omit<React.ComponentProps<'section'>, 'title'>) {
    return (
        <section
            className="grid gap-3 rounded-2xl border bg-card p-4 text-sm shadow-xs"
            {...rest}
        >
            {title && <h2 className="font-semibold">{title}</h2>}
            {children}
        </section>
    );
}
