'use client';

import { Hourglass } from 'lucide-react';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { useT } from '@/i18n/client';

/**
 * Too many requests at once and nothing to show yet: whoever renders it
 * tries again by itself (lib/rate-limit.ts).
 */
export function BusyNotice({ className }: { className?: string }) {
    const t = useT();
    return (
        <Empty className={className} role="status" data-testid="busy-notice">
            <EmptyHeader>
                <EmptyMedia variant="icon">
                    <Hourglass />
                </EmptyMedia>
                <EmptyTitle>{t('overview.error.busyTitle')}</EmptyTitle>
                <EmptyDescription>
                    {t('overview.error.busyBody')}
                </EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
}
