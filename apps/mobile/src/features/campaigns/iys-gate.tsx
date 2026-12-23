import { useRouter } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import { Alert } from 'react-native';

import type { Schemas } from '@/api/client';
import { useI18n } from '@/i18n/i18n';
import { ChoiceCard, Notice } from '@/ui/kit';

import { useRecordIysGateChoice } from './api';
import { gateChoices, iysCounts } from './iys';
import { count } from './model';

/** The text version the app's dialog shows (as the web panel's). */
const TEXT_VERSION = 'iys-gate-2026-12';

/**
 * Opens the İYS dialog after a start stopped at the rule: "Send only to
 * people who consented" or "Open İYS in the Market" (where the free
 * extension is installed). The choice is recorded.
 */
export function useIysGate(onConsentedOnly: () => void) {
    const { t, intl } = useI18n();
    const router = useRouter();
    const record = useRecordIysGateChoice();
    const send = (
        choice: Schemas['IysGateChoiceRequest']['choice'],
        unconsented?: number,
    ) =>
        record.mutate({
            choice,
            text_version: TEXT_VERSION,
            ...(unconsented !== undefined ? { unconsented } : {}),
        });
    return (iys?: Schemas['CampaignPreflightIys']) =>
        Alert.alert(
            t('campaigns.wizard.iys.gateTitle'),
            [
                iys ? iysCounts(t, iys, intl) : null,
                t('campaigns.wizard.iys.gateBody'),
            ]
                .filter(Boolean)
                .join('\n\n'),
            [
                {
                    text: t('campaigns.wizard.iys.consentedOnly'),
                    onPress: () => {
                        send('consented_only', iys?.unconsented);
                        onConsentedOnly();
                    },
                },
                {
                    text: t('campaigns.wizard.iys.openMarket'),
                    onPress: () => {
                        send('install', iys?.unconsented);
                        router.push({
                            pathname: '/market/[key]',
                            params: { key: 'iys' },
                        } as never);
                    },
                },
                {
                    text: t('common.cancel'),
                    style: 'cancel',
                    onPress: () => send('dismissed', iys?.unconsented),
                },
            ],
        );
}

/** The review's İYS block: counts and "send only to people who consented". */
export function IysReview({
    iys,
    consentedOnly,
    onConsentedOnly,
}: {
    iys: Schemas['CampaignPreflightIys'];
    consentedOnly: boolean;
    onConsentedOnly: (v: boolean) => void;
}) {
    const { t, intl } = useI18n();
    if (iys.in_scope === 0) return null;
    const checked = iys.extension_active
        ? t('campaigns.wizard.iys.checked', {
              ret: count(iys.ret, intl),
              unknown: count(iys.unknown, intl),
              unavailable: count(iys.unavailable, intl),
          })
        : undefined;
    return (
        <>
            <Notice
                testID="preflight-iys"
                tone={
                    gateChoices(iys).length && iys.unconsented && !consentedOnly
                        ? 'warning'
                        : 'info'
                }
                icon={ShieldCheck}
                title={t('campaigns.wizard.iys.title')}
                body={[iysCounts(t, iys, intl), checked]
                    .filter(Boolean)
                    .join('\n')}
            />
            {iys.unconsented > 0 ? (
                <ChoiceCard
                    testID="preflight-consented-only"
                    icon={ShieldCheck}
                    title={t('campaigns.wizard.iys.consentedOnly')}
                    body={t('campaigns.wizard.iys.consentedOnlyHint')}
                    selected={consentedOnly}
                    onPress={() => onConsentedOnly(!consentedOnly)}
                />
            ) : null}
        </>
    );
}
