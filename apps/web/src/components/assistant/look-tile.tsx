import type { CSSProperties } from 'react';
import {
    Calendar,
    ChartColumn,
    CreditCard,
    FileText,
    Heart,
    Inbox,
    Lightbulb,
    MapPin,
    Megaphone,
    MessageCircle,
    Package,
    Phone,
    ShoppingBag,
    Star,
    Tag,
    Truck,
    UserPlus,
    type LucideIcon,
} from 'lucide-react';
import type { LookIcon } from '@/lib/assistant-look';
import { inkOf } from '@/lib/color';
import { cn } from '@/lib/utils';

export const LOOK_GLYPHS: Record<LookIcon, LucideIcon> = {
    inbox: Inbox,
    bag: ShoppingBag,
    megaphone: Megaphone,
    file: FileText,
    person: UserPlus,
    tag: Tag,
    truck: Truck,
    chart: ChartColumn,
    star: Star,
    heart: Heart,
    calendar: Calendar,
    card: CreditCard,
    box: Package,
    phone: Phone,
    pin: MapPin,
    idea: Lightbulb,
};

/** The colours of a tile, readable in both themes. */
export function tintOf(color: string): CSSProperties {
    return {
        '--tile': color,
        '--tile-ink': inkOf(color, 'light'),
        '--tile-ink-dark': inkOf(color, 'dark'),
    } as CSSProperties;
}

export const TINT =
    'bg-[color-mix(in_oklab,var(--tile)_13%,transparent)] text-(--tile-ink) dark:bg-[color-mix(in_oklab,var(--tile)_24%,transparent)] dark:text-(--tile-ink-dark)';

/** An icon on a tile of its colour; in the theme's own colour without one. */
export function LookTile({
    icon,
    color,
    className,
}: {
    icon?: LookIcon;
    color?: string;
    className?: string;
}) {
    const Glyph = icon ? LOOK_GLYPHS[icon] : MessageCircle;
    return (
        <span
            aria-hidden
            data-icon={icon}
            style={color ? tintOf(color) : undefined}
            className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-lg [&>svg]:size-4',
                color ? TINT : 'bg-primary/10 text-primary',
                className,
            )}
        >
            <Glyph />
        </span>
    );
}
