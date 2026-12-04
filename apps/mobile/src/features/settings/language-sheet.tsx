import { Text } from 'react-native';

import { localeFlags, localeNames, locales } from '@/i18n/config';
import { useT } from '@/i18n/i18n';
import type { LocalePreference } from '@/preferences/preferences';
import { NativeSheet, SheetRow, SheetSection } from '@/ui/kit';

/** A language's flag; the phone's own emoji. */
export function Flag({ code }: { code: keyof typeof localeFlags }) {
    return (
        <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            maxFontSizeMultiplier={1.2}
            style={{ fontSize: 24, lineHeight: 30, width: 32 }}
        >
            {localeFlags[code]}
        </Text>
    );
}

/** The app's languages with their flags, each in its own words. */
export function LanguageSheet<T extends LocalePreference>({
    visible,
    title,
    value,
    options,
    onClose,
    onPick,
}: {
    visible: boolean;
    title: string;
    value: T;
    /** In this order; "system" is the phone's language. */
    options: readonly T[];
    onClose: () => void;
    onPick: (v: T) => void;
}) {
    const t = useT();
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={title}
            testID="language-sheet"
        >
            <SheetSection>
                {options.map((v) => (
                    <SheetRow
                        key={v}
                        testID={`language-${v}`}
                        leading={<Flag code={v} />}
                        title={
                            v === 'system'
                                ? t('settings.languageSystem')
                                : localeNames[v as (typeof locales)[number]]
                        }
                        choice="radio"
                        checked={v === value}
                        onPress={() => {
                            onPick(v);
                            onClose();
                        }}
                    />
                ))}
            </SheetSection>
        </NativeSheet>
    );
}
