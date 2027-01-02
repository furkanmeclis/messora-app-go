import { Languages, Search } from 'lucide-react-native';
import { useState } from 'react';

import { useT } from '@/i18n/i18n';
import {
    NativeSheet,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
} from '@/ui/kit';

import { searchLanguages } from './languages';

/** Meta's template languages by their own names, with a search. */
export function LanguagePicker({
    visible,
    onClose,
    selected,
    onPick,
}: {
    visible: boolean;
    onClose: () => void;
    selected?: string;
    onPick: (code: string) => void;
}) {
    const t = useT();
    const [q, setQ] = useState('');
    const found = searchLanguages(q);
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            icon={Languages}
            title={t('templates.builder.languageTitle')}
            testID="language-picker"
        >
            <TextField
                testID="language-search"
                label={t('common.search')}
                icon={Search}
                value={q}
                onChangeText={setQ}
                autoCapitalize="none"
                autoCorrect={false}
            />
            {found.length ? (
                <SheetSection>
                    {found.map((l) => (
                        <SheetRow
                            key={l.code}
                            testID={`language-${l.code}`}
                            title={l.name}
                            subtitle={l.code}
                            checked={l.code === selected}
                            onPress={() => {
                                onPick(l.code);
                                onClose();
                            }}
                        />
                    ))}
                </SheetSection>
            ) : (
                <SheetText>{t('campaigns.wizard.noMatch')}</SheetText>
            )}
        </NativeSheet>
    );
}
