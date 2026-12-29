import { useQuery } from '@tanstack/react-query';
import { MousePointerClick, TriangleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { unwrap } from '@/api/client';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { ChoiceCard, FieldError, GroupBox, SheetText } from '@/ui/kit';

import { campaignKeys } from './api';
import { count, type Campaign } from './model';
import { Notice } from './pills';
import { AmountRow } from './results';

export type ButtonAutomation = Pick<
    Schemas['TemplateButton'],
    'button_text' | 'state' | 'automation_id' | 'automation_name'
>;

type Loaded = {
    data?: { buttons: ButtonAutomation[] };
    isError: boolean;
};

/** The quick reply buttons of a template and what they start in campaigns. */
export function useTemplateButtons(templateId?: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.buttons(ws.id, `template:${templateId}`),
        enabled: Boolean(templateId),
        // Somebody may have changed them in the panel.
        staleTime: 0,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/templates/{templateId}/button-automations', {
                        params: { path: { templateId: templateId! } },
                    }),
                )
            ).data,
    });
}

/** A campaign's buttons: the copy it keeps, else its template's now. */
export function useCampaignButtons(campaignId: string) {
    const { api, ws } = useApi();
    return useQuery({
        queryKey: campaignKeys.buttons(ws.id, campaignId),
        staleTime: 0,
        queryFn: async () =>
            (
                await unwrap(
                    api.GET('/campaigns/{campaignId}/button-automations', {
                        params: { path: { campaignId } },
                    }),
                )
            ).data,
    });
}

/**
 * Whether a start asks if the automations run: one that is only switched
 * off may be on again when a customer taps; a deleted one never runs.
 */
export const asksToRun = (buttons: ButtonAutomation[] = []) =>
    buttons.some((b) => b.state === 'ready' || b.state === 'inactive');

/**
 * Before a campaign starts: which button starts which automation, and
 * whether they run for this campaign. Shows nothing without assignments.
 */
export function ButtonQuestion({
    loaded,
    value,
    onChange,
    missing,
}: {
    loaded: Loaded;
    value: boolean | null;
    onChange: (run: boolean) => void;
    /** The person tried to start without an answer. */
    missing: boolean;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    if (loaded.isError)
        return (
            <Notice
                testID="buttons-unread"
                tone="warning"
                icon={TriangleAlert}
                title={t('campaigns.buttons.unread')}
            />
        );
    const buttons = (loaded.data?.buttons ?? []).filter(
        (b) => b.state !== 'unassigned',
    );
    if (!buttons.length) return null;
    return (
        <View testID="button-question" style={{ gap: spacing.sm }}>
            <SheetText kind="heading">{t('campaigns.buttons.title')}</SheetText>
            {buttons.map((b) => (
                <SheetText key={b.button_text}>
                    {`${b.button_text} → ${b.automation_name ?? ''}${
                        b.state === 'inactive' ||
                        b.state === 'deleted' ||
                        b.state === 'button_missing'
                            ? ` (${t(`campaigns.buttons.state.${b.state}`)})`
                            : ''
                    }`}
                </SheetText>
            ))}
            {asksToRun(buttons) ? (
                <View
                    role="radiogroup"
                    accessibilityLabel={t('campaigns.buttons.question')}
                    style={{ gap: spacing.sm }}
                >
                    <SheetText kind="note">
                        {t('campaigns.buttons.question')}
                    </SheetText>
                    <ChoiceCard
                        testID="buttons-yes"
                        title={t('campaigns.buttons.yes')}
                        selected={value === true}
                        onPress={() => onChange(true)}
                    />
                    <ChoiceCard
                        testID="buttons-no"
                        title={t('campaigns.buttons.no')}
                        selected={value === false}
                        onPress={() => onChange(false)}
                    />
                    {missing && value === null ? (
                        <FieldError testID="buttons-missing">
                            {t('campaigns.buttons.missing')}
                        </FieldError>
                    ) : null}
                </View>
            ) : (
                <SheetText kind="note">
                    {t('campaigns.buttons.noneCanRun')}
                </SheetText>
            )}
        </View>
    );
}

/** How many people tapped each button and how many automations started. */
export function ButtonResults({ campaign: c }: { campaign: Campaign }) {
    const { t, intl } = useI18n();
    const data = useCampaignButtons(c.id).data;
    if (!data?.frozen || !data.buttons.length) return null;
    const sent = c.counts?.sent ?? 0;
    return (
        <GroupBox
            testID="campaign-buttons"
            title={t('campaigns.buttons.results')}
            footer={t(
                data.run
                    ? 'campaigns.buttons.resultsOn'
                    : 'campaigns.buttons.resultsOff',
            )}
        >
            {data.buttons.map((b) => (
                <AmountRow
                    key={b.button_text}
                    icon={MousePointerClick}
                    label={b.button_text}
                    hint={
                        b.automation_name
                            ? t('campaigns.buttons.started', {
                                  name: b.automation_name,
                                  count: count(b.started, intl),
                              })
                            : undefined
                    }
                    value={count(b.pressed, intl)}
                    ratio={sent ? b.pressed / sent : null}
                />
            ))}
        </GroupBox>
    );
}
