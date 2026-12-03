'use client';

import { FileSearch, TrendingUp } from 'lucide-react';
import { TabNav } from '@/components/tab-nav';
import { useT } from '@/i18n/client';

export function SearchTabs({ tab }: { tab: 'results' | 'index' }) {
    const t = useT();
    return (
        <TabNav
            label={t('google.search.title')}
            items={[
                {
                    href: '/google/search',
                    label: t('google.search.tabs.results'),
                    icon: TrendingUp,
                    active: tab === 'results',
                },
                {
                    href: '/google/search?tab=index',
                    label: t('google.search.tabs.index'),
                    icon: FileSearch,
                    active: tab === 'index',
                },
            ]}
        />
    );
}
