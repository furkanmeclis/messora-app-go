'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from '@/i18n/client';
import { useActiveInView } from '@/lib/use-active-in-view';
import { cn } from '@/lib/utils';
import { SETTINGS_NAV } from '../nav';

/** Platform settings' own navigation (a column; a strip on phones). */
export function SettingsNav() {
    const t = useT();
    const pathname = usePathname();
    const strip = useActiveInView<HTMLElement>(pathname);
    const active = (href: string) =>
        href === '/settings'
            ? pathname === '/settings'
            : pathname === href || pathname.startsWith(href + '/');
    return (
        <nav
            ref={strip}
            aria-label={t('platform.nav.settings')}
            data-testid="settings-nav"
            className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0"
        >
            <div className="flex gap-1 lg:sticky lg:top-20 lg:flex-col lg:gap-4">
                {SETTINGS_NAV.filter((g) => g.items.length > 0).map((g) => (
                    <div
                        key={g.id}
                        className="flex gap-1 lg:flex-col lg:gap-0.5"
                    >
                        <p className="hidden px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase lg:block">
                            {t(g.label)}
                        </p>
                        {g.items.map((i) => (
                            <Link
                                key={i.href}
                                href={i.href}
                                prefetch={false}
                                aria-current={
                                    active(i.href) ? 'page' : undefined
                                }
                                className={cn(
                                    'flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors',
                                    active(i.href)
                                        ? 'bg-primary/10 font-medium text-foreground'
                                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                )}
                            >
                                <i.icon className="size-4" />
                                {t(i.label)}
                            </Link>
                        ))}
                    </div>
                ))}
            </div>
        </nav>
    );
}
