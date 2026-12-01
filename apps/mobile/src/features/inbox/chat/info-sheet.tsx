import { Check, CheckCheck, Clock3, XCircle } from 'lucide-react-native';
import { Text, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { NativeSheet, systemType } from '@/ui/kit';

import type { ChatPalette } from './palette';
import { messageSnippet, messageTimes } from './thread';

type InboxMessage = Schemas['InboxMessage'];

function Row({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    const { colors } = useTheme();
    return (
        <View
            accessible
            accessibilityLabel={`${label}: ${value}`}
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 12,
                borderBottomWidth: 0.5,
                borderBottomColor: colors.border,
            }}
        >
            {icon}
            <Text style={[systemType.body, { color: colors.text, flex: 1 }]}>
                {label}
            </Text>
            <Text style={[systemType.subhead, { color: colors.textMuted }]}>
                {value}
            </Text>
        </View>
    );
}

/** Message info: who sent it and when it was sent, delivered and read. */
export function MessageInfoSheet({
    message,
    onClose,
    palette,
}: {
    message: InboxMessage | null;
    onClose: () => void;
    palette: ChatPalette;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const m = message;
    const when = (iso?: string) =>
        iso
            ? new Intl.DateTimeFormat(intl, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
              }).format(Date.parse(iso))
            : t('inbox.infoSheet.notYet');
    const times = m ? messageTimes(m) : {};
    const outbound = m?.direction === 'outbound';
    const by = !m
        ? ''
        : m.sent_by === 'ai' || m.source === 'ai'
          ? t('inbox.infoSheet.ai')
          : m.source === 'automation'
            ? t('inbox.infoSheet.automation')
            : m.source === 'campaign'
              ? t('inbox.infoSheet.campaign')
              : m.sent_by === 'api_key' || m.source === 'api'
                ? t('inbox.infoSheet.api')
                : t('inbox.infoSheet.person');
    return (
        <NativeSheet
            visible={Boolean(m)}
            onClose={onClose}
            title={t('inbox.infoSheet.title')}
            testID="message-info"
        >
            {m ? (
                <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
                    <Text
                        numberOfLines={3}
                        style={[
                            systemType.subhead,
                            {
                                color: palette.onBubble,
                                backgroundColor: outbound
                                    ? palette.outBubble
                                    : palette.inBubble,
                                padding: 10,
                                borderRadius: 10,
                                overflow: 'hidden',
                                marginBottom: 8,
                            },
                        ]}
                    >
                        {messageSnippet(t, m)}
                    </Text>
                    {outbound ? (
                        <>
                            <Row
                                icon={
                                    <Check color={colors.textMuted} size={18} />
                                }
                                label={t('inbox.infoSheet.sent')}
                                value={when(times.sent)}
                            />
                            <Row
                                icon={
                                    <CheckCheck
                                        color={colors.textMuted}
                                        size={18}
                                    />
                                }
                                label={t('inbox.infoSheet.delivered')}
                                value={when(times.delivered)}
                            />
                            <Row
                                icon={
                                    <CheckCheck
                                        color={palette.read}
                                        size={18}
                                    />
                                }
                                label={t('inbox.infoSheet.read')}
                                value={when(times.read)}
                            />
                            {times.failed ? (
                                <Row
                                    icon={
                                        <XCircle
                                            color={colors.danger}
                                            size={18}
                                        />
                                    }
                                    label={t('inbox.infoSheet.failed')}
                                    value={when(times.failed)}
                                />
                            ) : null}
                            <Row
                                icon={
                                    <Clock3
                                        color={colors.textMuted}
                                        size={18}
                                    />
                                }
                                label={t('inbox.infoSheet.by')}
                                value={by}
                            />
                            {m.error_title || m.error_code ? (
                                <Text
                                    style={[
                                        systemType.footnote,
                                        { color: colors.danger, marginTop: 8 },
                                    ]}
                                >
                                    {t('inbox.infoSheet.error')}:{' '}
                                    {[m.error_code, m.error_title]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </Text>
                            ) : null}
                        </>
                    ) : (
                        <Row
                            icon={<Check color={colors.textMuted} size={18} />}
                            label={t('inbox.infoSheet.received')}
                            value={when(m.occurred_at)}
                        />
                    )}
                </View>
            ) : null}
        </NativeSheet>
    );
}
