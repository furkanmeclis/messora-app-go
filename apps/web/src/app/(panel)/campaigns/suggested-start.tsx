'use client';

import { AlertTriangle, CalendarClock, KeyRound } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { intlLocale } from '@/i18n/config';
import { useLocale, useT } from '@/i18n/client';
import { formatInZone } from '@/lib/timezone';
import type { Campaign } from '@/lib/types';

/**
 * The start a draft's creator suggests: nothing starts by it. Once it is
 * over this says so. chosen: the form opened with it.
 */
export function SuggestedStart({
    suggested,
    timezone,
    chosen = false,
}: {
    suggested: { at: string; passed: boolean };
    timezone: string;
    chosen?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const date = formatInZone(suggested.at, timezone, intlLocale(locale));
    return (
        <Alert
            data-testid="suggested-start"
            data-passed={suggested.passed || undefined}
        >
            {suggested.passed ? <AlertTriangle /> : <CalendarClock />}
            <AlertTitle>
                {t(
                    suggested.passed
                        ? 'campaigns.suggested.passed'
                        : chosen
                          ? 'campaigns.suggested.chosen'
                          : 'campaigns.suggested.at',
                    { date },
                )}
            </AlertTitle>
            {(suggested.passed || !chosen) && (
                <AlertDescription>
                    {t(
                        suggested.passed
                            ? 'campaigns.suggested.passedHint'
                            : 'campaigns.suggested.hint',
                    )}
                </AlertDescription>
            )}
        </Alert>
    );
}

/** Says that an API key created the campaign, and which one. */
export function ApiCreatedBadge({
    campaign: c,
    withKey = false,
}: {
    campaign: Pick<Campaign, 'created_by_api_key'>;
    withKey?: boolean;
}) {
    const t = useT();
    const key = c.created_by_api_key;
    if (!key) return null;
    const full = t('campaigns.suggested.viaKey', { key: key.name });
    return (
        <Badge variant="outline" title={full} data-testid="campaign-via-api">
            <KeyRound /> {withKey ? full : t('campaigns.suggested.viaApi')}
        </Badge>
    );
}
