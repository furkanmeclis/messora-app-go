import { Circle } from 'lucide-react-native';
import { useState } from 'react';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    HeaderButton,
    NativeSheet,
    SheetRow,
    SheetSection,
    useToast,
} from '@/ui/kit';

import { backAt, useMyStatus, useSetMyStatus } from './api';

const BREAKS = [15, 30, 60] as const;

/**
 * My status in Departments mode (automatic assignment skips members who
 * are busy or on a break): a header button with the status dot and a
 * sheet to change it.
 */
export function StatusButton() {
    const { t } = useI18n();
    const { colors } = useTheme();
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const status = useMyStatus(true);
    const set = useSetMyStatus();
    const [problem, setProblem] = useState<string | null>(null);
    // Hidden while the extension is not active (the API refuses).
    if (status.isError || !status.data) return null;
    const value = status.data.status;
    const tone =
        value === 'available'
            ? colors.success
            : value === 'busy'
              ? colors.danger
              : value === 'break'
                ? colors.warning
                : colors.textMuted;
    const pick = (next: 'available' | 'busy' | 'break', minutes?: number) => {
        setProblem(null);
        set.mutate(
            minutes
                ? { status: next, back_at: backAt(minutes) }
                : { status: next },
            {
                onSuccess: () => {
                    toast.show(t('departments.status.saved'), 'success');
                    setOpen(false);
                },
                onError: (err) => setProblem(errorMessage(t, err)),
            },
        );
    };
    return (
        <>
            <HeaderButton
                testID="my-status"
                icon={Circle}
                color={tone}
                label={`${t('departments.status.title')}: ${t(`departments.status.${value}`)}`}
                onPress={() => setOpen(true)}
            />
            <NativeSheet
                testID="status-sheet"
                visible={open}
                onClose={() => setOpen(false)}
                title={t('departments.status.title')}
                size="auto"
                error={problem}
            >
                <SheetSection>
                    <SheetRow
                        title={t('departments.status.available')}
                        checked={value === 'available'}
                        onPress={() => pick('available')}
                    />
                    <SheetRow
                        title={t('departments.status.busy')}
                        checked={value === 'busy'}
                        onPress={() => pick('busy')}
                    />
                    {BREAKS.map((m) => (
                        <SheetRow
                            key={m}
                            title={t('departments.status.breakFor', {
                                minutes: m,
                            })}
                            onPress={() => pick('break', m)}
                        />
                    ))}
                </SheetSection>
            </NativeSheet>
        </>
    );
}
