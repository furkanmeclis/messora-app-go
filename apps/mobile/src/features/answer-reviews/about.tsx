import { Alert, Switch, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n, useT } from '@/i18n/i18n';
import { GroupBox, Notice, SheetText, useToast } from '@/ui/kit';

import { useReviewSettings } from './api';
import type { ReviewState } from './logic';

/** What is reviewed, why and for how long; everybody may read it. */
export function AboutReviews({ state: s }: { state: ReviewState }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    return (
        <GroupBox testID="answer-reviews-about">
            <View style={{ gap: spacing.md }}>
                <SheetText kind="heading">
                    {t('answerReviews.about.title')}
                </SheetText>
                <SheetText>{t('answerReviews.about.purpose')}</SheetText>
                <SheetText>{t('answerReviews.about.scope')}</SheetText>
                <SheetText>{t('answerReviews.about.never')}</SheetText>
                <SheetText>
                    {t(
                        s.managers
                            ? 'answerReviews.about.managers'
                            : 'answerReviews.about.private',
                    )}
                </SheetText>
                <SheetText>
                    {t('answerReviews.about.keep', { days: s.retention_days })}
                </SheetText>
                <SheetText>{t('answerReviews.about.rights')}</SheetText>
                {s.enabled_at ? (
                    <SheetText kind="note">
                        {t('answerReviews.about.since', {
                            date: new Intl.DateTimeFormat(intl, {
                                dateStyle: 'long',
                            }).format(new Date(s.enabled_at)),
                        })}
                    </SheetText>
                ) : null}
            </View>
        </GroupBox>
    );
}

/** The company's two switches, for who changes its settings. */
export function ReviewSwitches({ state: s }: { state: ReviewState }) {
    const t = useT();
    const { spacing } = useTheme();
    const toast = useToast();
    const change = useReviewSettings();
    const blocked = !s.enabled && !s.available;

    const save = (enabled: boolean, managers: boolean, told: boolean) =>
        change.mutate(
            { enabled, managers },
            {
                onSuccess: () =>
                    toast.show(
                        t(
                            told
                                ? 'answerReviews.settings.on'
                                : 'answerReviews.settings.saved',
                        ),
                        'success',
                    ),
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    // Switching on tells the whole team: asked first, with the legal note.
    const ask = (managers: boolean) =>
        Alert.alert(
            t(
                managers
                    ? 'answerReviews.settings.confirmManagers'
                    : 'answerReviews.settings.confirmOn',
            ),
            t('answerReviews.settings.legal'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('answerReviews.settings.confirm'),
                    onPress: () => save(true, managers, true),
                },
            ],
        );
    return (
        <GroupBox testID="answer-reviews-switches">
            <View style={{ gap: spacing.lg }}>
                <Notice
                    tone="warning"
                    title={t('answerReviews.settings.legal')}
                />
                {blocked ? (
                    <Notice
                        title={t(
                            s.needs_permit
                                ? 'answerReviews.settings.region'
                                : 'answerReviews.settings.unavailable',
                        )}
                    />
                ) : null}
                <Row
                    testID="answer-reviews-enabled"
                    label={t('answerReviews.settings.enabled')}
                    hint={t('answerReviews.settings.enabledHint')}
                    value={s.enabled}
                    disabled={blocked || change.isPending}
                    onChange={(on) =>
                        on ? ask(false) : save(false, false, false)
                    }
                />
                <Row
                    testID="answer-reviews-managers"
                    label={t('answerReviews.settings.managers')}
                    hint={t('answerReviews.settings.managersHint')}
                    value={s.managers}
                    disabled={!s.enabled || change.isPending}
                    onChange={(on) =>
                        on ? ask(true) : save(true, false, false)
                    }
                />
                <SheetText kind="note">
                    {t('answerReviews.settings.credits')}
                </SheetText>
            </View>
        </GroupBox>
    );
}

function Row({
    testID,
    label,
    hint,
    value,
    disabled,
    onChange,
}: {
    testID: string;
    label: string;
    hint: string;
    value: boolean;
    disabled: boolean;
    onChange: (on: boolean) => void;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
            }}
        >
            <View style={{ flex: 1, gap: spacing.xs }}>
                <SheetText>{label}</SheetText>
                <SheetText kind="note">{hint}</SheetText>
            </View>
            <Switch
                testID={testID}
                accessibilityLabel={label}
                value={value}
                disabled={disabled}
                trackColor={{ true: colors.primary }}
                onValueChange={onChange}
            />
        </View>
    );
}
