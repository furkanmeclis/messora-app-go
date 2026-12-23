'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { useT } from '@/i18n/client';
import { evidenceHref } from '@/lib/iys';
import { Section } from '../section';

function day(d: Date): string {
    return d.toISOString().slice(0, 10);
}

/** The consent evidence of a period as CSV. */
export function IysEvidence() {
    const t = useT();
    const [to, setTo] = useState(() => day(new Date()));
    const [from, setFrom] = useState(() =>
        day(new Date(Date.now() - 90 * 24 * 3600 * 1000)),
    );
    return (
        <Section
            title={t('iys.evidence.title')}
            description={t('iys.evidence.description')}
        >
            <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1.5 text-sm">
                    <label htmlFor="iys-from" className="block font-medium">
                        {t('iys.evidence.from')}
                    </label>
                    <DatePicker
                        id="iys-from"
                        value={from}
                        onValueChange={setFrom}
                    />
                </div>
                <div className="space-y-1.5 text-sm">
                    <label htmlFor="iys-to" className="block font-medium">
                        {t('iys.evidence.to')}
                    </label>
                    <DatePicker id="iys-to" value={to} onValueChange={setTo} />
                </div>
                <Button asChild variant="outline" disabled={!from || !to}>
                    <a href={evidenceHref(from, to)} download>
                        <Download /> {t('iys.evidence.download')}
                    </a>
                </Button>
            </div>
        </Section>
    );
}
