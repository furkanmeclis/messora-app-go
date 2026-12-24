'use client';

import { usePathname } from 'next/navigation';
import { Settings2, Timer, Users } from 'lucide-react';
import { TabNav } from '@/components/tab-nav';
import { useT } from '@/i18n/client';

/** The tabs of one department: members, settings and service targets. */
export function DepartmentTabs({
    id,
    members,
    sla,
}: {
    id: string;
    members: number;
    sla: boolean;
}) {
    const t = useT();
    const path = usePathname();
    const base = `/departments/${id}`;
    const items = [
        {
            href: base,
            label: t('departments.membersTitle'),
            icon: Users,
            count: members,
        },
        {
            href: `${base}/settings`,
            label: t('departments.tabSettings'),
            icon: Settings2,
        },
        ...(sla
            ? [{ href: `${base}/sla`, label: t('sla.policies'), icon: Timer }]
            : []),
    ];
    return (
        <TabNav
            className="mb-6"
            label={t('departments.tabs')}
            items={items.map((i) => ({
                ...i,
                active: path === i.href,
                scroll: false,
            }))}
        />
    );
}
