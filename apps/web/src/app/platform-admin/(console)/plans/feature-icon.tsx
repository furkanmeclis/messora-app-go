import {
    Bot,
    Boxes,
    Cable,
    ChartColumn,
    Contact,
    FileText,
    Folder,
    Globe,
    Handshake,
    Inbox,
    KeyRound,
    LifeBuoy,
    Mail,
    Megaphone,
    MessageSquare,
    Puzzle,
    Server,
    Store,
    Ticket,
    UserCog,
    Webhook,
    Workflow,
    type LucideIcon,
} from 'lucide-react';
import { OraMono } from '@/components/ora/ora-icon';
import { cn } from '@/lib/utils';

/** The icon of each plan feature (the API's feature keys). */
export const FEATURE_ICONS: Record<string, LucideIcon> = {
    custom_smtp: Mail,
    byo_ai_keys: KeyRound,
    custom_domain: Globe,
    public_api: Cable,
    webhooks: Webhook,
    ai_agents: Bot,
    ai_assistant: OraMono,
    partner: Handshake,
    mcp_server: Server,
    mcp_contacts: Contact,
    mcp_inbox: Inbox,
    mcp_messaging: MessageSquare,
    mcp_templates: FileText,
    mcp_campaigns: Megaphone,
    mcp_automations: Workflow,
    mcp_webhooks: Webhook,
    mcp_library: Folder,
    mcp_insights: ChartColumn,
    mcp_market: Store,
    mcp_ai_profiles: UserCog,
    mcp_support: LifeBuoy,
    mcp_departments: Boxes,
    mcp_tickets: Ticket,
};

/** A feature's icon on a soft tile; a feature without one gets a puzzle piece. */
export function FeatureIcon({
    feature,
    muted = false,
    className,
}: {
    feature: string;
    /** The feature is off. */
    muted?: boolean;
    className?: string;
}) {
    const Icon = FEATURE_ICONS[feature] ?? Puzzle;
    return (
        <span
            aria-hidden
            data-feature-icon={feature}
            className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-lg',
                muted
                    ? 'bg-muted text-muted-foreground'
                    : 'bg-primary/10 text-primary',
                className,
            )}
        >
            <Icon className="size-4" />
        </span>
    );
}
