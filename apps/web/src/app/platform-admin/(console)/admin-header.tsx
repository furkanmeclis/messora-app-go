'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSyncExternalStore, useTransition } from 'react';
import { useTheme } from 'next-themes';
import {
    Keyboard,
    Languages,
    LogOut,
    Monitor,
    Moon,
    Sun,
    UserRound,
} from 'lucide-react';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { localeNames, locales, type Locale } from '@/i18n/config';
import { useT } from '@/i18n/client';
import { setAdminLocaleAction } from '../admin-actions';
import { ACCOUNT_ITEM, activeItem, type NavContext } from './nav';

const noSubscription = () => () => {};

/**
 * The top bar: sidebar toggle, breadcrumbs from the navigation config
 * (section › item › tab), the shortcut list, language, colour scheme and
 * the admin's own menu (account, sign out).
 */
export function AdminHeader({
    email,
    locale,
    nav,
}: {
    email: string;
    locale: Locale;
    nav: NavContext;
}) {
    const t = useT();
    const pathname = usePathname();
    const router = useRouter();
    const { theme, setTheme } = useTheme();
    const [, start] = useTransition();
    const hit = activeItem(pathname, nav);
    const tab = hit?.tab;
    // A page below the item or its tab (a ticket, an error) is a detail.
    const detail = hit && pathname !== (tab ?? hit.item).href;
    // The item itself is the current page only when it has no tabs.
    const itemIsPage = hit && !tab && !detail;
    // The server does not know the stored theme: the first render shows the
    // neutral icon, or the whole page would be rendered again in the browser.
    const hydrated = useSyncExternalStore(
        noSubscription,
        () => true,
        () => false,
    );
    const ThemeIcon = !hydrated
        ? Monitor
        : theme === 'light'
          ? Sun
          : theme === 'dark'
            ? Moon
            : Monitor;
    return (
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur md:px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
                orientation="vertical"
                className="mr-1 h-4 data-vertical:self-center"
            />
            <Breadcrumb
                className="min-w-0 flex-1"
                data-testid="admin-breadcrumbs"
            >
                <BreadcrumbList className="flex-nowrap">
                    <BreadcrumbItem className="hidden sm:inline-flex">
                        <BreadcrumbLink asChild>
                            <Link href="/">{t('platform.name')}</Link>
                        </BreadcrumbLink>
                    </BreadcrumbItem>
                    {hit && hit.item.href !== '/' && (
                        <>
                            <BreadcrumbSeparator className="hidden sm:block" />
                            <BreadcrumbItem className="hidden md:inline-flex">
                                {t(hit.group)}
                            </BreadcrumbItem>
                            <BreadcrumbSeparator className="hidden md:block" />
                            <BreadcrumbItem className="min-w-0">
                                {itemIsPage ? (
                                    <BreadcrumbPage className="truncate">
                                        {t(hit.item.label)}
                                    </BreadcrumbPage>
                                ) : (
                                    <BreadcrumbLink asChild>
                                        <Link
                                            href={hit.item.href}
                                            className="truncate"
                                        >
                                            {t(hit.item.label)}
                                        </Link>
                                    </BreadcrumbLink>
                                )}
                            </BreadcrumbItem>
                            {tab && (
                                <>
                                    <BreadcrumbSeparator />
                                    <BreadcrumbItem>
                                        {detail ? (
                                            <BreadcrumbLink asChild>
                                                <Link href={tab.href}>
                                                    {t(tab.label)}
                                                </Link>
                                            </BreadcrumbLink>
                                        ) : (
                                            <BreadcrumbPage>
                                                {t(tab.label)}
                                            </BreadcrumbPage>
                                        )}
                                    </BreadcrumbItem>
                                </>
                            )}
                            {detail && (
                                <>
                                    <BreadcrumbSeparator />
                                    <BreadcrumbItem>
                                        <BreadcrumbPage>
                                            {t('admin.shell.detail')}
                                        </BreadcrumbPage>
                                    </BreadcrumbItem>
                                </>
                            )}
                        </>
                    )}
                </BreadcrumbList>
            </Breadcrumb>
            <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('admin.shell.shortcuts')}
                title={t('admin.shell.shortcuts') + ' (?)'}
                onClick={() =>
                    window.dispatchEvent(new Event('messora:shortcuts-open'))
                }
            >
                <Keyboard />
            </Button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('admin.shell.language')}
                        data-testid="admin-language"
                    >
                        <Languages />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuLabel>
                        {t('admin.shell.language')}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuRadioGroup
                        value={locale}
                        onValueChange={(v) =>
                            start(async () => {
                                await setAdminLocaleAction(v);
                                router.refresh();
                            })
                        }
                    >
                        {locales.map((l) => (
                            <DropdownMenuRadioItem key={l} value={l}>
                                {localeNames[l]}
                            </DropdownMenuRadioItem>
                        ))}
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('common.theme')}
                        data-testid="admin-theme"
                    >
                        <ThemeIcon />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuRadioGroup
                        value={theme ?? 'system'}
                        onValueChange={setTheme}
                    >
                        <DropdownMenuRadioItem value="light">
                            <Sun /> {t('admin.shell.light')}
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="dark">
                            <Moon /> {t('admin.shell.dark')}
                        </DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="system">
                            <Monitor /> {t('admin.shell.system')}
                        </DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="max-w-56 gap-1.5 px-2"
                        aria-label={t('platform.nav.userMenu')}
                        data-testid="admin-user-menu"
                    >
                        <UserRound />
                        <span className="hidden truncate text-muted-foreground lg:inline">
                            {email}
                        </span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-52">
                    <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                        {email}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                        <Link href={ACCOUNT_ITEM.href} prefetch={false}>
                            <ACCOUNT_ITEM.icon />
                            {t('platform.nav.account')}
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <form action="/logout" method="post">
                        <DropdownMenuItem asChild>
                            <button type="submit" className="w-full">
                                <LogOut />
                                {t('platform.nav.signOut')}
                            </button>
                        </DropdownMenuItem>
                    </form>
                </DropdownMenuContent>
            </DropdownMenu>
        </header>
    );
}
