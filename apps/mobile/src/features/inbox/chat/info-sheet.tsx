import {
    Bot,
    Check,
    CheckCheck,
    Eye,
    Send,
    UserRound,
    XCircle,
} from 'lucide-react-native';
import { Text } from 'react-native';

import type { Schemas } from '@/api/client';
import { deliveryError } from '@/features/campaigns/failures';
import { useI18n } from '@/i18n/i18n';
import {
    ErrorNotice,
    NativeSheet,
    SheetButton,
    SheetInfo,
    SheetSection,
    SheetText,
    systemType,
} from '@/ui/kit';

import { autoReplyReasons } from './auto-reply';
import type { ChatPalette } from './palette';
import {
    connectedAuthor,
    messageSnippet,
    messageTimes,
    senderKey,
} from './thread';

type InboxMessage = Schemas['InboxMessage'];

/** Message info: who sent it and when it was sent, delivered and read. */
export function MessageInfoSheet({
    message,
    onClose,
    palette,
    onReal,
    onSettings,
}: {
    message: InboxMessage | null;
    onClose: () => void;
    palette: ChatPalette;
    /** Set for members who may say it is no automatic reply. */
    onReal?: (m: InboxMessage) => void;
    /** Set for members who may see the settings of automatic replies. */
    onSettings?: () => void;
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
    const reasons = m ? autoReplyReasons(t, m) : [];
    const byTeam =
        m?.auto_reply?.decided_by === 'agent' ||
        m?.auto_reply?.decided_by === 'same_text';
    const by = m
        ? connectedAuthor(t, m) || t(`inbox.infoSheet.${senderKey(m)}`)
        : '';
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
                    {reasons.length > 0 ? (
                        <>
                            <SheetSection>
                                {reasons.map((r, i) => (
                                    <SheetInfo
                                        key={r}
                                        testID={`auto-reply-reason-${i}`}
                                        icon={Bot}
                                        label={t('inbox.autoReply.label')}
                                        value={r}
                                    />
                                ))}
                            </SheetSection>
                            {byTeam ? null : (
                                <SheetText kind="note">
                                    {t('inbox.autoReply.guess')}
                                </SheetText>
                            )}
                            {onReal ? (
                                <SheetButton
                                    testID="auto-reply-real"
                                    icon={UserRound}
                                    label={t('inbox.autoReply.markReal')}
                                    onPress={() => {
                                        onReal(m);
                                        onClose();
                                    }}
                                />
                            ) : null}
                            {onSettings ? (
                                <SheetButton
                                    plain
                                    testID="auto-reply-settings"
                                    label={t('inbox.autoReply.settings')}
                                    onPress={onSettings}
                                />
                            ) : null}
                        </>
                    ) : null}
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
