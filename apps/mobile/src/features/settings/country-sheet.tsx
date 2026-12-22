import { Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';

import { useI18n } from '@/i18n/i18n';
import {
    NativeSheet,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
} from '@/ui/kit';

import { countryList } from './region';

/** More results than this are not read; more letters narrow them. */
const MAX = 60;

/** A country's flag: the phone's own emoji from the two letters. */
export function countryFlag(code: string): string {
    return String.fromCodePoint(
        ...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)),
    );
}

/** Picks a country: the current one first, then a search by name or code. */
export function CountrySheet({
    visible,
    title,
    value,
    onClose,
    onPick,
}: {
    visible: boolean;
    title: string;
    value: string | undefined;
    onClose: () => void;
    onPick: (country: string) => void;
}) {
    const { t, locale } = useI18n();
    const [query, setQuery] = useState('');
    const all = useMemo(() => countryList(locale), [locale]);
    const q = query.trim().toLocaleLowerCase(locale);
    const found = q
        ? all.filter(
              (c) =>
                  c.name.toLocaleLowerCase(locale).includes(q) ||
                  c.code.toLowerCase() === q,
          )
        : all;
    const close = () => {
        setQuery('');
        onClose();
    };
    const current = all.find((c) => c.code === value);
    const row = (c: { code: string; name: string }) => (
        <SheetRow
            key={c.code}
            testID={`country-${c.code}`}
            title={`${countryFlag(c.code)}  ${c.name}`}
            choice="radio"
            checked={c.code === value}
            onPress={() => {
                onPick(c.code);
                close();
            }}
        />
    );
    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            title={title}
            size="full"
            testID="country-sheet"
        >
            <TextField
                testID="country-search"
                label={t('settings.countrySearch')}
                icon={Search}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
            />
            {!q && current ? <SheetSection>{row(current)}</SheetSection> : null}
            {found.length ? (
                <SheetSection>{found.slice(0, MAX).map(row)}</SheetSection>
            ) : (
                <SheetText>{t('settings.countryNone')}</SheetText>
            )}
        </NativeSheet>
    );
}
