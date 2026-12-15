import { Check, CheckCheck, Eye, Send, XCircle } from 'lucide-react-native';
import { Text } from 'react-native';

import type { Schemas } from '@/api/client';
import { deliveryError } from '@/features/campaigns/failures';
import { useI18n } from '@/i18n/i18n';
import {
    ErrorNotice,
    NativeSheet,
    SheetInfo,
    SheetSection,
    systemType,
} from '@/ui/kit';

import type { ChatPalette } from './palette';
import { messageSnippet, messageTimes } from './thread';

type InboxMessage = Schemas['InboxMessage'];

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
                <>
                    <Text
                        numberOfLines={3}
                        style={[
                            systemType.subhead,
                            {
                                color: palette.onBubble,
                                backgroundColor: outbound
                                    ? palette.outBubble
                                    : palette.inBubble,
                                padding: 12,
                                borderRadius: 14,
                                overflow: 'hidden',
                            },
                        ]}
                    >
                        {messageSnippet(t, m)}
                    </Text>
                    {outbound ? (
                        <SheetSection>
                            <SheetInfo
                                icon={Check}
                                label={t('inbox.infoSheet.sent')}
                                value={when(times.sent)}
                            />
                            <SheetInfo
                                icon={CheckCheck}
                                label={t('inbox.infoSheet.delivered')}
                                value={when(times.delivered)}
                            />
                            <SheetInfo
                                icon={Eye}
                                label={t('inbox.infoSheet.read')}
                                value={when(times.read)}
                            />
                            {times.failed ? (
                                <SheetInfo
                                    icon={XCircle}
                                    label={t('inbox.infoSheet.failed')}
                                    value={when(times.failed)}
                                />
                            ) : null}
                            <SheetInfo
                                icon={Send}
                                label={t('inbox.infoSheet.by')}
                                value={by}
                            />
                        </SheetSection>
                    ) : (
                        <SheetSection>
                            <SheetInfo
                                icon={Check}
                                label={t('inbox.infoSheet.received')}
                                value={when(m.occurred_at)}
                            />
                        </SheetSection>
                    )}
                    {outbound && (m.error_title || m.error_code) ? (
                        <ErrorNotice
                            title={t('inbox.infoSheet.error')}
                            body={[
                                m.error_code,
                                deliveryError(t, m.error_code, m.error_title),
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                        />
                    ) : null}
                </>
            ) : null}
        </NativeSheet>
    );
}
