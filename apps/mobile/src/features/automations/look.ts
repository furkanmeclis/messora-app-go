import {
    AlarmClock,
    Ban,
    Bot,
    Braces,
    CircleCheckBig,
    Forward,
    GitBranch,
    Hourglass,
    LifeBuoy,
    Mail,
    MailCheck,
    Megaphone,
    MessageSquareText,
    MessagesSquare,
    MousePointerClick,
    Newspaper,
    PencilLine,
    Puzzle,
    Reply,
    SmilePlus,
    Sparkles,
    StickyNote,
    Tag,
    UserPlus,
    UserRound,
    UsersRound,
    VolumeX,
    Webhook,
    Zap,
    type LucideIcon,
} from 'lucide-react-native';

import type { IconTone } from '@/ui/kit';

type Look = { icon: LucideIcon; tone: IconTone };

const TRIGGERS: Record<string, LucideIcon> = {
    message_received: MessageSquareText,
    new_contact: UserPlus,
    tag_added: Tag,
    message_status: MailCheck,
    conversation_closed: CircleCheckBig,
    subscription_request: Newspaper,
    window_closing: Hourglass,
    no_reply: AlarmClock,
    campaign_reply: Megaphone,
    reaction: SmilePlus,
    template_button: MousePointerClick,
    ai_escalation: LifeBuoy,
    extension_event: Puzzle,
};

/** What starts an automation, as an icon. */
export const triggerIcon = (type: string): LucideIcon => TRIGGERS[type] ?? Zap;

const STEPS: Record<string, Look> = {
    reply: { icon: Reply, tone: 'success' },
    send_template: { icon: Newspaper, tone: 'success' },
    send_email: { icon: Mail, tone: 'success' },
    add_tag: { icon: Tag, tone: 'primary' },
    remove_tag: { icon: Tag, tone: 'primary' },
    add_to_group: { icon: UsersRound, tone: 'primary' },
    set_field: { icon: PencilLine, tone: 'primary' },
    assign: { icon: UserRound, tone: 'primary' },
    close_conversation: { icon: CircleCheckBig, tone: 'primary' },
    add_internal_note: { icon: StickyNote, tone: 'primary' },
    http_request: { icon: Webhook, tone: 'neutral' },
    delay: { icon: Hourglass, tone: 'warning' },
    mute: { icon: VolumeX, tone: 'warning' },
    condition: { icon: GitBranch, tone: 'warning' },
    handoff_to_human: { icon: Forward, tone: 'primary' },
    handoff_to_ai: { icon: Bot, tone: 'ai' },
    ai_extract_fields: { icon: Braces, tone: 'ai' },
    ai_route_to_agent: { icon: Forward, tone: 'ai' },
    ai_auto_reply: { icon: MessagesSquare, tone: 'ai' },
    extension_action: { icon: Puzzle, tone: 'neutral' },
};

/** A step's icon and colour; new AI steps of a newer API stay AI. */
export function stepLook(type: string): Look {
    return (
        STEPS[type] ??
        (type.startsWith('ai_')
            ? { icon: Sparkles, tone: 'ai' }
            : { icon: Zap, tone: 'neutral' })
    );
}

/** How a run ended, as an icon. */
export function runLook(status: string): Look {
    switch (status) {
        case 'completed':
            return { icon: CircleCheckBig, tone: 'success' };
        case 'failed':
            return { icon: Ban, tone: 'danger' };
        case 'waiting':
            return { icon: Hourglass, tone: 'warning' };
        case 'cancelled':
            return { icon: Ban, tone: 'neutral' };
        default:
            return { icon: Zap, tone: 'primary' };
    }
}
