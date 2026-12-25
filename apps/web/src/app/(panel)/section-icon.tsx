'use client';

import { usePathname } from 'next/navigation';
import {
    BadgePercent,
    Filter,
    FolderOpen,
    Tags,
    Upload,
    Zap,
    type LucideIcon,
} from 'lucide-react';
import { activeNav } from '@/lib/navigation';

/** Pages of a section that carry their tab's icon. */
const PAGES: [string, LucideIcon][] = [
    ['/contacts/groups', FolderOpen],
    ['/contacts/tags', Tags],
    ['/contacts/segments', Filter],
    ['/contacts/import', Upload],
    ['/templates/offers', BadgePercent],
    ['/settings/quick-replies', Zap],
];

/** The icon of the current page or section, in a tinted tile. */
export function SectionIcon() {
    const path = usePathname();
    const Icon =
        PAGES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ??
        activeNav(path)?.icon;
    if (!Icon) return null;
    return (
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary/20 to-primary/5 text-primary ring-1 ring-primary/15">
            <Icon className="size-5" />
        </span>
    );
}
