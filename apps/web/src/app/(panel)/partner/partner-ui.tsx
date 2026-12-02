'use client';

import { usePathname } from 'next/navigation';
import { BarChart3, Settings2, Users, type LucideIcon } from 'lucide-react';
import { TabNav } from '@/components/tab-nav';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import { statusTone } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';

export { CostValue, fmtNumber, Kpi } from '@/components/partner-usage';
export { NAME_CELL } from '@/components/partner-usage';

/** Section tabs of the provider pages. */
export function PartnerNav() {
    const t = useT();
    const pathname = usePathname();
    const items: { href: string; label: string; icon: LucideIcon }[] = [
        {
            href: '/partner/customers',
            label: t('provider.nav.customers'),
            icon: Users,
        },
        {
            href: '/partner/usage',
            label: t('provider.nav.usage'),
            icon: BarChart3,
        },
        {
            href: '/partner/settings',
            label: t('provider.nav.settings'),
            icon: Settings2,
        },
    ];
    return (
        <TabNav
            className="mb-6"
            label={t('provider.nav.label')}
            items={items.map((i) => ({
                ...i,
                active:
                    pathname === i.href || pathname.startsWith(`${i.href}/`),
            }))}
        />
    );
}

const TONES = {
    success: 'border-success/40 bg-success/10 text-success',
    info: 'border-primary/30 bg-primary/10 text-primary',
    muted: 'text-muted-foreground',
    destructive: 'border-destructive/40 bg-destructive/10 text-destructive',
    warning:
        'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
} as const;

/** A send's status. */
export function SendStatus({
    status,
}: {
    status: Schemas['PartnerMessageStatus'];
}) {
    const t = useT();
    return (
        <Badge variant="outline" className={TONES[statusTone(status)]}>
            {t(`provider.common.statuses.${status}`)}
        </Badge>
    );
}

/** A customer's status. */
export function CustomerStatus({
    status,
}: {
    status: Schemas['PartnerCustomerStatus'];
}) {
    const t = useT();
    return status === 'active' ? (
        <Badge variant="outline" className={TONES.success}>
            {t('provider.common.active')}
        </Badge>
    ) : (
        <Badge variant="outline" className={TONES.warning}>
            {t('provider.common.suspended')}
        </Badge>
    );
}
