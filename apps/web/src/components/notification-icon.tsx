import {
    Bell,
    BookUser,
    Bot,
    Building2,
    CircleCheckBig,
    CreditCard,
    FileText,
    Inbox,
    LifeBuoy,
    Megaphone,
    Scale,
    ShieldCheck,
    Smartphone,
    Sparkles,
    type LucideIcon,
} from 'lucide-react';
import { OraMono } from '@/components/ora/ora-icon';

const ICONS: Record<string, LucideIcon> = {
    inbox: Inbox,
    campaigns: Megaphone,
    contacts: BookUser,
    automations: Bot,
    channels: Smartphone,
    billing: CreditCard,
    support: LifeBuoy,
    security: ShieldCheck,
    approvals: CircleCheckBig,
    templates: FileText,
    ai: Sparkles,
    assistant: OraMono,
    routines: OraMono,
    departments: Building2,
    compliance: Scale,
};

/** The icon of a notification's category. */
export function NotificationIcon({
    category,
    className,
}: {
    category: string;
    className?: string;
}) {
    const Icon = ICONS[category] ?? Bell;
    return <Icon className={className} />;
}
