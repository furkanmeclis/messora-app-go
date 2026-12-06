import { Globe, MapPin, Search, Smartphone } from 'lucide-react-native';
import { useState } from 'react';

import { useI18n } from '@/i18n/i18n';
import { deviceTimeZone, formatIn, offsetLabel, safeTimeZone } from '@/ui/date';
import {
    NativeSheet,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
} from '@/ui/kit';

import {
    searchZones,
    ZONE_REGIONS,
    zoneCity,
    zonesIn,
    type ZoneRegion,
} from './time-zones';

/** More results than this are not read; more words narrow them. */
const MAX = 40;

/**
 * Picks a time zone: the phone's and the current one first, a search by
 * city, country or offset, and every zone by region. Each shows the time
 * there now, so the right one is recognised without knowing its name.
 */
export function TimeZoneSheet({
    visible,
    value,
    onClose,
    onPick,
}: {
    visible: boolean;
    value: string;
    onClose: () => void;
    onPick: (zone: string) => void;
}) {
    const { t, locale, intl } = useI18n();
    const [query, setQuery] = useState('');
    const [region, setRegion] = useState<ZoneRegion | null>(null);
    // Read when the sheet opens; the list does not tick.
    const [now] = useState(() => new Date());
    const device = deviceTimeZone();
    const found = searchZones(query, locale, now);

    const close = () => {
        setQuery('');
        setRegion(null);
        onClose();
    };
    // A zone this phone's system does not know cannot be shown.
    const row = (zone: string, note?: string) =>
        safeTimeZone(zone) !== zone ? null : (
            <SheetRow
                key={zone}
                testID={`zone-${zone}`}
                icon={
                    note ? (zone === device ? Smartphone : MapPin) : undefined
                }
                title={zoneCity(zone, locale)}
                subtitle={[
                    note,
                    offsetLabel(now, zone),
                    formatIn(now, zone, intl, {
                        hour: '2-digit',
                        minute: '2-digit',
                    }),
                ]
                    .filter(Boolean)
                    .join(' · ')}
                choice="radio"
                checked={zone === value}
                onPress={() => {
                    onPick(zone);
                    close();
                }}
            />
        );

    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            onBack={region ? () => setRegion(null) : undefined}
            title={
                region ? t(`settings.zones.${region}`) : t('settings.timezone')
            }
            size="full"
            testID="time-zone-sheet"
        >
            {region ? (
                <SheetSection>
                    {zonesIn(region, locale).map((z) => row(z))}
                </SheetSection>
            ) : (
                <>
                    <TextField
                        testID="zone-search"
                        label={t('settings.zoneSearch')}
                        icon={Search}
                        placeholder={t('settings.zoneSearchExample')}
                        value={query}
                        onChangeText={setQuery}
                        autoCapitalize="none"
                        autoCorrect={false}
                    />
                    {query.trim() ? (
                        found.length ? (
                            <SheetSection>
                                {found.slice(0, MAX).map((z) => row(z))}
                            </SheetSection>
                        ) : (
                            <SheetText>{t('settings.zoneNone')}</SheetText>
                        )
                    ) : (
                        <>
                            <SheetSection title={t('settings.zoneSuggested')}>
                                {value !== device
                                    ? row(value, t('settings.zoneCurrent'))
                                    : null}
                                {row(device, t('settings.zoneDevice'))}
                            </SheetSection>
                            <SheetSection title={t('settings.zoneRegions')}>
                                {ZONE_REGIONS.map((r) => (
                                    <SheetRow
                                        key={r}
                                        testID={`zone-region-${r}`}
                                        icon={Globe}
                                        title={t(`settings.zones.${r}`)}
                                        onPress={() => setRegion(r)}
                                    />
                                ))}
                            </SheetSection>
                        </>
                    )}
                </>
            )}
        </NativeSheet>
    );
}
