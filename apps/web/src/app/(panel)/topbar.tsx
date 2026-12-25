'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useTheme } from 'next-themes';
import {
    Bell,
    Megaphone,
    MessageCircle,
    Moon,
    Search,
    Send,
    Sparkles,
    Sun,
} from 'lucide-react';
import { SidebarTrigger } from '@/components/ui/sidebar';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import {
    useRealtimeEvents,
    useRealtimeState,
    type RealtimeEvent,
} from '@/components/realtime';
import { useModKey } from '@/hooks/use-mod-key';
import { useT } from '@/i18n/client';
import type { Translate } from '@/i18n/translate';
import { activeNav } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { CommandPalette } from './command-palette';
import { NotificationCenter } from '@/components/notification-center';
import { toggleAssistant } from '@/components/assistant/events';
import { LanguageMenu } from './language-menu';
import { pressedKey } from '@/lib/pressed-key';

type FeedItem = {
    key: string;
    at: number;
    text: string;
    href?: string;
    icon: 'in' | 'out' | 'campaign' | 'status';
};

function describe(
    t: Translate,
    e: RealtimeEvent,
): Omit<FeedItem, 'key' | 'at'> | null {
    const word = (group: 'statuses' | 'kinds', v: unknown) => {
        const s = String(v ?? '');
        const k = `topbar.${group}.${s}` as Parameters<Translate>[0];
        const r = t(k);
        return r === k ? s : r;
    };
    switch (e.type) {
        case 'message.created':
            return e.direction === 'inbound'
                ? {
                      text: t('topbar.events.inbound', {
                          kind: word('kinds', e.message_type),
                      }),
                      icon: 'in',
                      href: e.conversation_id
                          ? `/inbox?c=${String(e.conversation_id)}`
                          : '/inbox',
                  }
                : {
                      text: t('topbar.events.outbound', {
                          kind: word('kinds', e.message_type),
                      }),
                      icon: 'out',
                  };
        case 'message.status':
            if (e.status !== 'failed') return null; // only what needs attention
            return {
                text: t('topbar.events.status', {
                    status: word('statuses', e.status),
                }),
                icon: 'status',
            };
        case 'campaign.updated':
            return {
                text: t('topbar.events.campaign', {
                    status: word('statuses', e.status),
                }),
                icon: 'campaign',
                href: `/campaigns/${String(e.campaign_id)}`,
            };
        default:
            return null;
    }
}

function ago(t: Translate, at: number, now: number) {
    const m = Math.floor((now - at) / 60000);
    return m < 1 ? t('topbar.justNow') : t('topbar.minutesAgo', { count: m });
}

/** From this scroll distance the bar turns into a floating strip. */
const SCROLLED_PX = 8;

function useScrolled(): boolean {
    return useSyncExternalStore(
        (onChange) => {
            window.addEventListener('scroll', onChange, { passive: true });
            return () => window.removeEventListener('scroll', onChange);
        },
        () => window.scrollY > SCROLLED_PX,
        () => false,
    );
}

/**
 * The panel's top bar: where you are, the command palette, the assistant,
 * notifications with the live activity, language and theme. Transparent at
 * the top of a page; a rounded frosted strip once the page scrolls.
 */
export function Topbar({
    userId,
    permissions,
    restricted,
    features,
    extensions,
}: {
    userId: string;
    permissions: string[];
    restricted: boolean;
    features: string[];
    /** The built-in extensions' states (/me tenant.plan.extensions):
     * pages of an extension that is not installed are left out. */
    extensions?: Readonly<Record<string, string>>;
}) {
    const t = useT();
    const pathname = usePathname();
    const router = useRouter();
    const state = useRealtimeState();
    const { resolvedTheme, setTheme } = useTheme();
    const [palette, setPalette] = useState(false);
    /** What another page's button searches for. */
    const [asked, setAsked] = useState('');
    const mod = useModKey();
    const [feed, setFeed] = useState<FeedItem[]>([]);
    const [now, setNow] = useState(() => Date.now());
    const section = activeNav(pathname);
    const scrolled = useScrolled();

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && pressedKey(e) === 'k') {
                e.preventDefault();
                setAsked('');
                setPalette((o) => !o);
            }
        };
        window.addEventListener('keydown', onKey);
        const openPalette = (e: Event) => {
            setAsked((e as CustomEvent<string | null>).detail ?? '');
            setPalette(true);
        };
        window.addEventListener('messora:palette-open', openPalette);
        const tick = setInterval(() => setNow(Date.now()), 30_000);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('messora:palette-open', openPalette);
            clearInterval(tick);
        };
    }, []);

    useRealtimeEvents((_channel, e) => {
        if (
            e.type === 'notification.created' &&
            e.kind === 'ai.credits_exhausted' &&
            !e.synced
        ) {
            toast.warning(t('plans.banner.credits'), {
                id: 'ai-credits-exhausted',
                action: {
                    label: t('plans.banner.link'),
                    onClick: () => router.push('/settings/plan'),
                },
            });
            router.refresh();
            return;
        }
        if (
            e.type === 'notification.created' &&
            e.kind === 'consent.opt_out_requested' &&
            !e.synced
        ) {
            const conversation =
                typeof e.conversation_id === 'string' ? e.conversation_id : '';
            toast.warning(t('consent.notification.optOutRequested'), {
                id: `consent-${String(e.contact_id ?? conversation)}`,
                action: conversation
                    ? {
                          label: t('consent.notification.open'),
                          onClick: () =>
                              router.push(
                                  `/inbox?status=all&c=${conversation}`,
                              ),
                      }
                    : undefined,
            });
            return;
        }
        if (
            e.type === 'notification.created' &&
            (e.kind === 'conversation.escalated' ||
                e.kind === 'conversation.handed_over') &&
            !e.synced
        ) {
            const conversation =
                typeof e.conversation_id === 'string' ? e.conversation_id : '';
            toast.info(
                t(
                    e.kind === 'conversation.escalated'
                        ? 'inbox.ai.notification.escalated'
                        : 'inbox.ai.notification.handedOver',
                ),
                {
                    id: `handoff-${conversation}`,
                    action: conversation
                        ? {
                              label: t('inbox.ai.notification.open'),
                              onClick: () =>
                                  router.push(
                                      `/inbox?status=all&c=${conversation}`,
                                  ),
                          }
                        : undefined,
                },
            );
            return;
        }
        const d = describe(t, e);
        if (d) {
            setFeed((f) =>
                [
                    {
                        ...d,
                        key: `${e.type}:${String(e.message_id ?? e.campaign_id)}:${Date.now()}`,
                        at: Date.now(),
                    },
                    ...f,
                ].slice(0, 30),
            );
        }
    });

    const iconButton =
        'relative flex size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 outline-none';

    return (
        <header
            // Sized by its own width: the page narrows beside the assistant.
            className="@container sticky top-0 z-30 h-(--topbar-h) shrink-0 px-2 pt-2"
            data-testid="topbar"
            data-realtime={state}
            data-scrolled={scrolled || undefined}
        >
            <div
                className={cn(
                    'flex h-full items-center gap-2 rounded-xl border border-transparent px-2 transition-[background-color,border-color,box-shadow] duration-200',
                    scrolled &&
                        'border-border/70 bg-background/75 shadow-sm shadow-black/[0.04] backdrop-blur-xl backdrop-saturate-150',
                )}
            >
                <SidebarTrigger className="-ml-1" />
                <span
                    aria-hidden
                    className="mr-1 h-5 w-px shrink-0 bg-border"
                />
                {section && (
                    <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
                        <section.icon className="size-4 shrink-0 text-primary" />
                        <span className="truncate">{t(section.label)}</span>
                    </div>
                )}

                <button
                    type="button"
                    onClick={() => {
                        setAsked('');
                        setPalette(true);
                    }}
                    className="mx-auto hidden h-9 w-full max-w-sm items-center gap-2 rounded-xl border bg-muted/40 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted @2xl:flex"
                >
                    <Search className="size-4" />
                    <span className="truncate">{t('topbar.search')}</span>
                    <kbd className="ml-auto rounded-md border bg-background px-1.5 text-[10px] font-medium">
                        {mod('K')}
                    </kbd>
                </button>

                <div className="ml-auto flex items-center gap-1 @2xl:ml-0">
                    <button
                        type="button"
                        aria-label={t('topbar.search')}
                        onClick={() => {
                            setAsked('');
                            setPalette(true);
                        }}
                        className={cn(iconButton, '@2xl:hidden')}
                    >
                        <Search className="size-4" />
                    </button>

                    {!restricted && (
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    aria-label={t('assistant.open')}
                                    onClick={() => toggleAssistant()}
                                    className={cn(iconButton, 'text-primary')}
                                    data-testid="topbar-assistant"
                                >
                                    <Sparkles className="size-4" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent>
                                {t('assistant.open')} · {mod('J')}
                            </TooltipContent>
                        </Tooltip>
                    )}

                    {!restricted && (
                        <NotificationCenter
                            userId={userId}
                            activity={
                                <ul className="max-h-80 overflow-y-auto p-1">
                                    {feed.length === 0 && (
                                        <li className="px-3 py-8 text-center text-xs text-muted-foreground">
                                            {t('topbar.activityEmpty')}
                                        </li>
                                    )}
                                    {feed.map((f) => {
                                        const Icon = {
                                            in: MessageCircle,
                                            out: Send,
                                            campaign: Megaphone,
                                            status: Bell,
                                        }[f.icon];
                                        const body = (
                                            <>
                                                <span
                                                    className={cn(
                                                        'flex size-7 shrink-0 items-center justify-center rounded-lg',
                                                        f.icon === 'in' &&
                                                            'bg-success/15 text-success',
                                                        f.icon === 'out' &&
                                                            'bg-muted text-muted-foreground',
                                                        f.icon === 'campaign' &&
                                                            'bg-primary/15 text-primary',
                                                        f.icon === 'status' &&
                                                            'bg-destructive/15 text-destructive',
                                                    )}
                                                >
                                                    <Icon className="size-3.5" />
                                                </span>
                                                <span className="min-w-0 flex-1 truncate">
                                                    {f.text}
                                                </span>
                                                <span className="shrink-0 text-[11px] text-muted-foreground">
                                                    {ago(t, f.at, now)}
                                                </span>
                                            </>
                                        );
                                        return (
                                            <li key={f.key}>
                                                {f.href ? (
                                                    <Link
                                                        href={f.href}
                                                        className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-accent"
                                                    >
                                                        {body}
                                                    </Link>
                                                ) : (
                                                    <div className="flex items-center gap-2.5 px-2 py-2 text-sm">
                                                        {body}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            }
                        />
                    )}

                    <LanguageMenu className={iconButton} />

                    <button
                        type="button"
                        aria-label={t('topbar.toggleTheme')}
                        onClick={() =>
                            setTheme(
                                resolvedTheme === 'dark' ? 'light' : 'dark',
                            )
                        }
                        className={iconButton}
                    >
                        <Sun className="size-4 dark:hidden" />
                        <Moon className="hidden size-4 dark:block" />
                    </button>
                </div>
            </div>

            <CommandPalette
                open={palette}
                initialQuery={asked}
                onOpenChange={setPalette}
                permissions={permissions}
                restricted={restricted}
                features={features}
                extensions={extensions}
                userId={userId}
            />
        </header>
    );
}
