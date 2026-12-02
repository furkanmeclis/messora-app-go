'use client';

import { usePathname } from 'next/navigation';
import { BarChart3, Inbox } from 'lucide-react';
import { TabNav } from '@/components/tab-nav';
import { useT } from '@/i18n/client';

/** Applications and the usage report of the provider programme. */
export function ProvidersTabs() {
    const t = useT();
    const pathname = usePathname();
    const report = pathname.startsWith('/providers/report');
    return (
        <TabNav
            className="mb-6"
            label={t('partners.admin.title')}
            items={[
                {
                    href: '/providers',
                    label: t('provider.admin.applications'),
                    icon: Inbox,
                    active: !report,
                },
                {
                    href: '/providers/report',
                    label: t('provider.admin.report'),
                    icon: BarChart3,
                    active: report,
                },
            ]}
        />
    );
}
