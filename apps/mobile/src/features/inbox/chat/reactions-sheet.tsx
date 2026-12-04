import { Text } from 'react-native';

import type { Schemas } from '@/api/client';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { NativeSheet, SheetRow, SheetSection } from '@/ui/kit';

import { reactorName, sortedReactions } from './reactions';

type InboxMessage = Schemas['InboxMessage'];

/**
 * Who reacted to a message (a tap on the bubble's badge): one row per
 * side, the customer first, with the emoji and when. The business's own
 * reaction can be removed from here while reacting is possible.
 */
export function ReactionsSheet({
    message,
    onClose,
    contactName,
    myId,
    canReact,
    onRemove,
}: {
    message: InboxMessage | null;
    onClose: () => void;
    contactName: string;
    myId?: string;
    canReact: boolean;
    onRemove: (m: InboxMessage) => void;
}) {
    const { t, intl } = useI18n();
    const list = sortedReactions(message?.reactions);
    return (
        <NativeSheet
            visible={Boolean(message)}
            onClose={onClose}
            title={t('inbox.chat.reactions')}
            testID="reactions-sheet"
        >
            <SheetSection>
                {list.map((r) => {
                    const own = r.direction === 'outbound';
                    const removable = own && canReact && Boolean(message);
                    const name = reactorName(t, r, contactName, myId);
                    const when = formatWhen(r.at, intl);
                    return (
                        <SheetRow
                            accessibilityLabel={[
                                `${r.emoji} ${name}`,
                                when,
                                removable ? t('inbox.chat.tapToRemove') : '',
                            ]
                                .filter(Boolean)
                                .join(', ')}
                            key={r.direction}
                            testID={`reaction-row-${r.direction}`}
                            leading={
                                <Text
                                    accessible={false}
                                    maxFontSizeMultiplier={1.4}
                                    style={{ fontSize: 26, lineHeight: 32 }}
                                >
                                    {r.emoji}
                                </Text>
                            }
                            title={name}
                            subtitle={[
                                when,
                                removable ? t('inbox.chat.tapToRemove') : '',
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                            onPress={
                                removable
                                    ? () => {
                                          onRemove(message!);
                                          onClose();
                                      }
                                    : undefined
                            }
                        />
                    );
                })}
            </SheetSection>
        </NativeSheet>
    );
}
