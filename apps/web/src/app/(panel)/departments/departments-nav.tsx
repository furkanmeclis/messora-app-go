'use client';

import { usePathname } from 'next/navigation';
import { Network, Settings2, Split, Webhook } from 'lucide-react';
import { TabNav } from '@/components/tab-nav';
import { useT } from '@/i18n/client';

/** Section tabs of the department pages. */
export function DepartmentsNav({ manage }: { manage: boolean }) {
    const t = useT();
    const path = usePathname();
    const items = [
        { href: '/departments', label: t('departments.title'), icon: Network },
        {
            href: '/departments/routing',
            label: t('departments.routing.title'),
            icon: Split,
        },
        ...(manage
            ? [
                  {
                      href: '/departments/classifier',
                      label: t('departments.classifier.title'),
                      icon: Webhook,
                  },
                  {
                      href: '/departments/settings',
                      label: t('departments.settingsTitle'),
                      icon: Settings2,
                  },
              ]
            : []),
    ];
    return (
        <TabNav
            className="mb-6"
            label={t('departments.title')}
            items={items.map((i) => ({ ...i, active: path === i.href }))}
        />
    );
}
