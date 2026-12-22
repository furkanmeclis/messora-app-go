'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { SectorGuidePanel, SectorPicker } from '@/components/sector-guide';
import { useT } from '@/i18n/client';
import type { Industry } from '@/lib/sector-guide';
import type { Schemas } from '@/lib/types';
import { saveIndustryAction, type Selection } from './actions';

export function RecommendationsClient({
    industry: initial,
    queued,
    packs,
    hasWhatsApp,
    canCreate,
    canChangeSector,
}: {
    industry: Industry | null;
    queued: Selection | null;
    /** The Market's ready automations (the guide links them). */
    packs: Schemas['Extension'][];
    hasWhatsApp: boolean;
    canCreate: boolean;
    canChangeSector: boolean;
}) {
    const t = useT();
    const [industry, setIndustry] = useState<Industry | null>(initial);
    const [, start] = useTransition();
    const choose = (i: Industry) => {
        setIndustry(i);
        if (!canChangeSector) return;
        start(async () => {
            const r = await saveIndustryAction(i);
            if (!r.ok) toast.error(r.message);
        });
    };
    return (
        <div className="max-w-6xl space-y-6">
            <section className="space-y-3 rounded-2xl border bg-card p-5 shadow-xs">
                <div>
                    <h2 className="font-semibold">{t('guide.choose')}</h2>
                    <p className="text-sm text-muted-foreground">
                        {t('guide.chooseHint')}
                    </p>
                </div>
                <SectorPicker value={industry} onChange={choose} />
            </section>
            {industry && (
                <section className="rounded-2xl border bg-card p-5 shadow-xs">
                    <SectorGuidePanel
                        key={industry}
                        industry={industry}
                        packs={packs}
                        initial={industry === initial ? queued : null}
                        hasWhatsApp={hasWhatsApp}
                        canCreate={canCreate}
                    />
                </section>
            )}
        </div>
    );
}
