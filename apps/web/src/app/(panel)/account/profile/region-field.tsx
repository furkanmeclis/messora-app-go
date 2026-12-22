'use client';

import { useMemo } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { Button } from '@/components/ui/button';
import { useLocale, useT } from '@/i18n/client';
import { isLocale, localeNames, type Locale } from '@/i18n/config';
import { countryOptions } from '@/lib/countries';
import { regionDefaults } from '@/lib/region';

/**
 * The person's own region. Changing it offers the region's language and
 * time zone; nothing else changes until the person accepts.
 */
export function RegionField({
    value,
    onChange,
    locale,
    timezone,
    offer,
    onUseDefaults,
}: {
    value: string;
    onChange: (country: string) => void;
    locale: Locale;
    timezone: string;
    /** The region was just changed: offer its language and time zone. */
    offer: boolean;
    onUseDefaults: (d: { locale: Locale; timezone: string }) => void;
}) {
    const t = useT();
    const viewer = useLocale();
    const countries = useMemo(() => countryOptions(viewer), [viewer]);
    const d = offer && value ? regionDefaults(value) : null;
    const suggested =
        d &&
        isLocale(d.locale) &&
        (d.locale !== locale || d.timezone !== timezone)
            ? { locale: d.locale, timezone: d.timezone }
            : null;
    return (
        <div className="space-y-2">
            <Combobox
                id="profile-country"
                options={countries}
                value={value}
                onValueChange={onChange}
                placeholder={t('account.profile.countryPlaceholder')}
                searchPlaceholder={t('common.searchPlaceholder')}
                emptyText={t('common.noResults')}
                aria-label={t('account.profile.country')}
            />
            {suggested && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm">
                    <span className="text-muted-foreground">
                        {t('account.profile.useRegionDefaults', {
                            language: localeNames[suggested.locale],
                            timezone: suggested.timezone.replaceAll('_', ' '),
                        })}
                    </span>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onUseDefaults(suggested)}
                    >
                        {t('account.profile.useRegionDefaultsAction')}
                    </Button>
                </div>
            )}
        </div>
    );
}
