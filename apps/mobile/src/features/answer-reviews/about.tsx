import {
    Ban,
    CalendarClock,
    Coins,
    Eye,
    MessageSquareText,
    Scale,
    ScanSearch,
    Shapes,
    ShieldCheck,
    Target,
    type LucideIcon,
} from 'lucide-react-native';
import { Alert, Switch, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { IconNote } from '@/features/assistant/ask-parts';
import type { OraHue } from '@/features/assistant/look';
import { HueBox } from '@/features/assistant/parts';
import { useI18n, useT } from '@/i18n/i18n';
import {
    GroupBox,
    MAX_FONT_SCALE,
    Notice,
    SheetText,
    systemType,
    useToast,
} from '@/ui/kit';

import { useReviewSettings } from './api';
import type { ReviewState } from './logic';

/** What is reviewed, why and for how long; everybody may read it. */
export function AboutReviews({ state: s }: { state: ReviewState }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const rows = [
        ['purpose', Target, 'indigo', t('answerReviews.about.purpose')],
        ['scope', ScanSearch, 'blue', t('answerReviews.about.scope')],
        ['never', Ban, 'pink', t('answerReviews.about.never')],
        [
            'who',
            Eye,
            'violet',
            t(
                s.managers
                    ? 'answerReviews.about.managers'
                    : 'answerReviews.about.private',
            ),
        ],
        [
            'keep',
            CalendarClock,
            'orange',
            t('answerReviews.about.keep', { days: s.retention_days }),
        ],
        ['rights', ShieldCheck, 'teal', t('answerReviews.about.rights')],
    ] as const;
    return (
        <GroupBox testID="answer-reviews-about">
            <View style={{ gap: spacing.lg }}>
                <View style={{ gap: 2 }}>
                    <SheetText kind="heading">
                        {t('answerReviews.about.title')}
                    </SheetText>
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
                {rows.map(([key, icon, hue, text]) => (
                    <View
                        key={key}
                        style={{ flexDirection: 'row', gap: spacing.md }}
                    >
                        <HueBox icon={icon} hue={hue} size={34} />
                        <View style={{ flex: 1, gap: 2 }}>
                            <Strong>
                                {t(`answerReviews.about.heads.${key}`)}
                            </Strong>
                            <SheetText kind="note">{text}</SheetText>
                        </View>
                    </View>
                ))}
            </View>
        </GroupBox>
    );
}

const Strong = ({ children }: { children: string }) => {
    const { colors } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.callout,
                { color: colors.text, fontWeight: '600' },
            ]}
        >
            {children}
        </Text>
    );
};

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
            `${t('answerReviews.settings.legalTitle')}. ${t('answerReviews.settings.legal')}`,
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('answerReviews.settings.confirm'),
                    onPress: () => save(true, managers, true),
                },
            ],
        );
    return (
        <View style={{ gap: spacing.md }}>
            <Notice
                tone="warning"
                icon={Scale}
                title={t('answerReviews.settings.legalTitle')}
                body={t('answerReviews.settings.legal')}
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
            <GroupBox testID="answer-reviews-switches">
                <View style={{ gap: spacing.lg }}>
                    <Row
                        testID="answer-reviews-enabled"
                        icon={MessageSquareText}
                        hue="indigo"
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
                        icon={Shapes}
                        hue="violet"
                        label={t('answerReviews.settings.managers')}
                        hint={t('answerReviews.settings.managersHint')}
                        value={s.managers}
                        disabled={!s.enabled || change.isPending}
                        onChange={(on) =>
                            on ? ask(true) : save(true, false, false)
                        }
                    />
                    <IconNote icon={Coins}>
                        {t('answerReviews.settings.credits')}
                    </IconNote>
                </View>
            </GroupBox>
        </View>
    );
}

function Row({
    testID,
    icon,
    hue,
    label,
    hint,
    value,
    disabled,
    onChange,
}: {
    testID: string;
    icon: LucideIcon;
    hue: OraHue;
    label: string;
    hint: string;
    value: boolean;
    disabled: boolean;
    onChange: (on: boolean) => void;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View style={{ gap: spacing.xs }}>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                }}
            >
                <HueBox icon={icon} hue={hue} />
                <View style={{ flex: 1 }}>
                    <Strong>{label}</Strong>
                </View>
                <Switch
                    testID={testID}
                    accessibilityLabel={label}
                    accessibilityHint={hint}
                    value={value}
                    disabled={disabled}
                    trackColor={{ true: colors.primary }}
                    onValueChange={onChange}
                />
            </View>
            <SheetText kind="note">{hint}</SheetText>
        </View>
    );
}
