import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { GroupBox, Pill, systemType, type PillTone } from '@/ui/kit';

import { useMyApprovals } from './api';

const TONES: Record<string, PillTone> = {
    pending: 'warning',
    approved: 'success',
    rejected: 'danger',
};

/**
 * My template requests waiting for (or decided by) the company's approval.
 * Deciding stays on the web panel; nothing shows without requests.
 */
export function MyApprovalRequests() {
    const { t } = useI18n();
    const { colors } = useTheme();
    const list = useMyApprovals(true);
    const items = (list.data ?? []).slice(0, 10);
    if (!items.length) return null;
    return (
        <GroupBox title={t('tickets.approvals.title')}>
            {items.map((r) => (
                <View
                    key={r.id}
                    testID="my-approval"
                    style={{ paddingVertical: 6, gap: 4 }}
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                        }}
                    >
                        <Text
                            style={[
                                systemType.subhead,
                                { color: colors.text, flex: 1 },
                            ]}
                        >
                            {r.summary}
                        </Text>
                        <Pill
                            label={t(`tickets.approvals.${r.status}`)}
                            tone={TONES[r.status] ?? 'neutral'}
                        />
                    </View>
                    {r.reason ? (
                        <Text
                            style={[
                                systemType.footnote,
                                { color: colors.textMuted },
                            ]}
                        >
                            {t('tickets.approvals.reason', {
                                reason: r.reason,
                            })}
                        </Text>
                    ) : null}
                </View>
            ))}
            <Text style={[systemType.footnote, { color: colors.textMuted }]}>
                {t('tickets.approvals.decideOnWeb')}
            </Text>
        </GroupBox>
    );
}
