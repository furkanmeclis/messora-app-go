'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    BadgeCheck,
    Bell,
    Blocks,
    Bot,
    Building2,
    ChartColumn,
    ClipboardCheck,
    CreditCard,
    DatabaseZap,
    FileCog,
    Gem,
    Gift,
    KeyRound,
    ListX,
    Lock,
    Mail,
    MessageCircle,
    MessageSquareOff,
    MoonStar,
    Phone,
    ReceiptText,
    ScrollText,
    ShieldAlert,
    SlidersHorizontal,
    Sparkles,
    Users,
    Webhook,
    Zap,
    type LucideIcon,
} from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    activeSettingsItem,
    type SettingsGroup,
    type VisibleSettingsItem,
} from '@/lib/settings-nav';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = {
    general: Building2,
    team: Users,
    plan: Gem,
    billing: CreditCard,
    referrals: Gift,
    meta: MessageCircle,
    'phone-numbers': Phone,
    'meta-rates': ReceiptText,
    consent: MessageSquareOff,
    iys: BadgeCheck,
    'campaign-protection': ShieldAlert,
    'quiet-hours': MoonStar,
    'auto-replies': Bot,
    'template-defaults': FileCog,
    'quick-replies': Zap,
    'ai-settings': Sparkles,
    'ai-usage': ChartColumn,
    'api-keys': KeyRound,
    webhooks: Webhook,
    mcp: Blocks,
    approvals: ClipboardCheck,
    'failed-jobs': ListX,
    email: Mail,
    'audit-log': ScrollText,
    privacy: DatabaseZap,
    notifications: Bell,
};

type Groups = { group: SettingsGroup; items: VisibleSettingsItem[] }[];

const label = (id: string) => `settingsNav.items.${id}` as MessageKey;

/**
 * The settings area's own navigation: a grouped rail on wide screens, a
 * select on narrow ones.
 */
export function SettingsNav({ groups }: { groups: Groups }) {
    const t = useT();
    const pathname = usePathname();
    const router = useRouter();
    const all = groups.flatMap((g) => g.items);
    const active = activeSettingsItem(pathname, all)?.id;
    // The menu scrolls with the page, not on its own: one taller than the
    // window stops once its last item is in view.
    const rail = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = rail.current;
        if (!el) return;
        const seen = new ResizeObserver(() =>
            el.style.setProperty('--rail', `${el.offsetHeight}px`),
        );
        seen.observe(el);
        return () => seen.disconnect();
    }, []);
    return (
        <>
            <div className="lg:hidden">
                <Select
                    value={active ?? ''}
                    onValueChange={(id) => {
                        const item = all.find((i) => i.id === id);
                        if (item) router.push(item.href);
                    }}
                >
                    <SelectTrigger
                        className="w-full"
                        aria-label={t('settingsNav.jump')}
                        data-testid="settings-nav-select"
                    >
                        <SelectValue placeholder={t('settingsNav.jump')} />
                    </SelectTrigger>
                    <SelectContent>
                        {groups.map((g) => (
                            <SelectGroup key={g.group}>
                                <SelectLabel>
                                    {t(`settingsNav.groups.${g.group}`)}
                                </SelectLabel>
                                {g.items.map((i) => {
                                    const Icon =
                                        ICONS[i.id] ?? SlidersHorizontal;
                                    return (
                                        <SelectItem key={i.id} value={i.id}>
                                            <Icon className="size-4" />
                                            {t(label(i.id))}
                                            {i.locked && (
                                                <Lock className="ml-auto size-3 opacity-60" />
                                            )}
                                        </SelectItem>
                                    );
                                })}
                            </SelectGroup>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <nav
                aria-label={t('settingsNav.label')}
                className="hidden self-stretch lg:block"
                data-testid="settings-nav"
            >
                <div
                    ref={rail}
                    className="sticky space-y-5 pb-4"
                    style={{
                        top: 'min(5rem, calc(100svh - var(--rail, 0px)))',
                    }}
                >
                    {groups.map((g) => (
                        <div key={g.group} className="space-y-1">
                            <p className="px-3 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
                                {t(`settingsNav.groups.${g.group}`)}
                            </p>
                            <ul className="space-y-0.5">
                                {g.items.map((i) => {
                                    const Icon =
                                        ICONS[i.id] ?? SlidersHorizontal;
                                    const on = i.id === active;
                                    return (
                                        <li key={i.id}>
                                            <Link
                                                href={i.href}
                                                prefetch={false}
                                                aria-current={
                                                    on ? 'page' : undefined
                                                }
                                                data-locked={i.locked}
                                                className={cn(
                                                    'group flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground',
                                                    on &&
                                                        'bg-accent font-medium text-accent-foreground',
                                                )}
                                            >
                                                <Icon
                                                    className={cn(
                                                        'size-4 shrink-0',
                                                        on && 'text-primary',
                                                    )}
                                                />
                                                <span className="min-w-0 flex-1 truncate">
                                                    {t(label(i.id))}
                                                </span>
                                                {i.locked && (
                                                    <Lock
                                                        className="size-3 opacity-60"
                                                        aria-label={t(
                                                            'gates.locked',
                                                        )}
                                                    />
                                                )}
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </div>
            </nav>
        </>
    );
}
