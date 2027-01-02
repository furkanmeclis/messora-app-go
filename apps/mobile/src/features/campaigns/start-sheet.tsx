import { CalendarClock, Play, Send, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { DateTimeField, useTimeZone } from '@/ui/date';
import {
    ChoiceCard,
    NativeSheet,
    SheetText,
    useConfirm,
    useToast,
} from '@/ui/kit';

import { useCampaignAction } from './api';
import { asksToRun, ButtonQuestion, useCampaignButtons } from './buttons';
import { categoryLabel, categoryRefusal, refusalText } from './category';
import type { Campaign } from './model';
import { Notice } from './pills';
import { presets, suggestedStart } from './schedule';

/** A chosen time that is still ahead. */
const valid = (at: string | null) => at !== null && Date.parse(at) > Date.now();

/**
 * Starts a draft: now or at a time. A time its creator suggested is chosen
 * already while it is ahead; once it is over the sheet says so.
 */
export function StartSheet({
    campaign: c,
    onClose,
}: {
    campaign: Campaign;
    onClose: () => void;
}) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const tz = useTimeZone();
    const toast = useToast();
    const confirm = useConfirm();
    const action = useCampaignAction(c.id);
    // What the person sees here is what they start.
    const [seen] = useState(c.updated_at);
    const [suggested] = useState(() => suggestedStart(c));
    const [later, setLater] = useState(suggested?.passed === false);
    const [when, setWhen] = useState<string | null>(
        suggested?.passed === false ? suggested.at : null,
    );
    const [tried, setTried] = useState(false);
    // What the template's buttons start, and the answer for this campaign.
    const buttons = useCampaignButtons(c.id);
    const [run, setRun] = useState<boolean | null>(null);
    const unanswered = run === null && asksToRun(buttons.data?.buttons);
    const submit = (confirmedCategory?: string) => {
        setTried(true);
        if ((later && !valid(when)) || unanswered) return;
        action.mutate(
            {
                action: 'start',
                scheduledAt: later && when ? when : undefined,
                seen,
                confirmedCategory,
                runButtons: run,
            },
            {
                onSuccess: () => {
                    toast.show(
                        t(
                            later
                                ? 'campaigns.wizard.scheduled'
                                : 'campaigns.done.start',
                        ),
                        'success',
                    );
                    onClose();
                },
                // Meta moved the template: another category is a decision.
                onError: async (err) => {
                    const moved = categoryRefusal(err);
                    if (!moved) return;
                    const ok = await confirm({
                        title: t('campaigns.category.title'),
                        name: c.name,
                        body: refusalText(t, moved, intl),
                        confirmLabel: t('campaigns.category.confirm', {
                            category: categoryLabel(t, moved.current),
                        }),
                        icon: Send,
                    });
                    if (ok) submit(moved.current);
                },
            },
        );
    };
    const date = suggested ? tz.format(suggested.at) : '';
    return (
        <NativeSheet
            visible
            testID="campaign-start-sheet"
            onClose={onClose}
            size="full"
            icon={Play}
            title={t('campaigns.confirm.startTitle')}
            subtitle={c.name}
            error={action.isError ? errorMessage(t, action.error) : undefined}
            action={{
                testID: 'campaign-start-confirm',
                icon: later ? CalendarClock : Send,
                label: t(
                    later
                        ? 'campaigns.wizard.schedule'
                        : 'campaigns.wizard.startCampaign',
                ),
                loading: action.isPending,
                onPress: () => submit(),
            }}
        >
            <SheetText>{t('campaigns.confirm.startBodyAll')}</SheetText>
            {suggested?.passed ? (
                <Notice
                    testID="suggested-passed"
                    tone="warning"
                    icon={TriangleAlert}
                    title={t('campaigns.suggested.passed', { date })}
                    body={t('campaigns.suggested.passedHint')}
                />
            ) : suggested ? (
                <SheetText kind="note">
                    {t('campaigns.suggested.chosen', { date })}
                </SheetText>
            ) : null}
            <View
                role="radiogroup"
                accessibilityLabel={t('campaigns.wizard.when')}
                style={{ gap: spacing.sm }}
            >
                <ChoiceCard
                    testID="start-now"
                    icon={Send}
                    title={t('campaigns.wizard.sendNow')}
                    body={t('campaigns.wizard.sendNowHint')}
                    selected={!later}
                    onPress={() => setLater(false)}
                />
                <ChoiceCard
                    testID="start-later"
                    icon={CalendarClock}
                    title={t('campaigns.wizard.sendLater')}
                    body={t('campaigns.wizard.sendLaterHint')}
                    selected={later}
                    onPress={() => setLater(true)}
                >
                    <DateTimeField
                        testID="start-when"
                        label={t('campaigns.wizard.when')}
                        value={when}
                        onChange={setWhen}
                        min={new Date()}
                        presets={presets(tz.zone).map((p) => ({
                            ...p,
                            label: t(
                                p.key === 'hour'
                                    ? 'campaigns.wizard.inAnHour'
                                    : 'campaigns.wizard.tomorrowMorning',
                            ),
                        }))}
                        error={
                            tried && later && !valid(when)
                                ? t('campaigns.wizard.missing.schedule')
                                : undefined
                        }
                    />
                </ChoiceCard>
            </View>
            <ButtonQuestion
                loaded={buttons}
                value={run}
                onChange={setRun}
                missing={tried}
            />
        </NativeSheet>
    );
}
