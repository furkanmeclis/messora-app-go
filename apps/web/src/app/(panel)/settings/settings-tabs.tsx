'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    BadgeCheck,
    Bell,
    BookOpen,
    Bot,
    ChartColumn,
    Cpu,
    CreditCard,
    DatabaseZap,
    ExternalLink,
    FileCog,
    Gem,
    Gift,
    KeyRound,
    Languages,
    Lock,
    Mail,
    MessageCircle,
    MessageSquareOff,
    MoonStar,
    Phone,
    PlugZap,
    ReceiptText,
    ScrollText,
    ShieldAlert,
    ShieldCheck,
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
    general: SlidersHorizontal,
    regional: Languages,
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
    'template-defaults': FileCog,
    'quick-replies': Zap,
    'ai-settings': Sparkles,
    'ai-profiles': Bot,
    'ai-providers': PlugZap,
    'ai-models': Cpu,
    'ai-usage': ChartColumn,
    'api-keys': KeyRound,
    webhooks: Webhook,
    'api-docs': BookOpen,
    email: Mail,
    security: ShieldCheck,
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
    return (
        <>
            <div className="lg:hidden">
                <Select
                    value={active ?? ''}
                    onValueChange={(id) => {
                        const item = all.find((i) => i.id === id);
                        if (!item) return;
                        if (item.external) window.open(item.href, '_blank');
                        else router.push(item.href);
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
                className="hidden lg:block"
                data-testid="settings-nav"
            >
                <div className="sticky top-20 max-h-[calc(100svh-6rem)] space-y-5 overflow-y-auto pr-1 pb-4">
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
                                                target={
                                                    i.external
                                                        ? '_blank'
                                                        : undefined
                                                }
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
                                                {i.external && (
                                                    <ExternalLink className="size-3 opacity-60" />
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
