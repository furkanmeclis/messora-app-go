import { useRouter } from 'expo-router';
import { MessagesSquare, SquarePen } from 'lucide-react-native';
import { useState } from 'react';

import { useLayout } from '@/design/layout';
import { useI18n } from '@/i18n/i18n';
import { EmptyState, IconButton, Screen, SplitView } from '@/ui';

import { ConversationList } from './conversation-list';
import { ConversationView } from './conversation-view';

/**
 * The inbox: on phones the list, a conversation pushed on top; on wide
 * windows the list and the open conversation side by side (and rotating
 * keeps the selection).
 */
export function InboxScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const router = useRouter();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const current = selected ?? initialId;
    return (
        <Screen
            title={t('inbox.title')}
            scroll={false}
            testID="inbox-screen"
            actions={
                <IconButton
                    testID="inbox-new"
                    icon={SquarePen}
                    label={t('inbox.new.title')}
                    onPress={() => router.push('/contacts')}
                />
            }
        >
            <SplitView
                list={
                    <ConversationList
                        selectedId={split ? current : undefined}
                        onSelect={(c) => {
                            if (split) setSelected(c.id);
                            else router.push(`/inbox/${c.id}`);
                        }}
                    />
                }
                detail={
                    current ? (
                        <ConversationView key={current} id={current} />
                    ) : (
                        <EmptyState
                            icon={MessagesSquare}
                            title={t('states.selectItem')}
                        />
                    )
                }
            />
        </Screen>
    );
}
